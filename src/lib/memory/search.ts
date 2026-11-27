import { FieldValue } from "firebase-admin/firestore";

import { adminDb } from "@/lib/firebase/admin";
import { generateJson, RERANK_SCHEMA, UTILITY_MODEL } from "@/lib/gemini/client";
import { extractSearchKeywords } from "@/lib/memory/keywords";
import type { LongTermMemory, MemoryCategory } from "@/lib/types";

const SEARCH_LIMIT = Number(process.env.MEMORY_SEARCH_LIMIT ?? 20);
const CONTEXT_LIMIT = Number(process.env.MEMORY_CONTEXT_LIMIT ?? 10);
const MAX_KEYWORD_QUERIES = 6;

function toMemory(
  id: string,
  data: FirebaseFirestore.DocumentData | undefined,
): LongTermMemory | null {
  if (!data) return null;
  return {
    id,
    userId: String(data.userId ?? ""),
    fact: String(data.fact ?? ""),
    category: (data.category ?? "other") as MemoryCategory,
    importance: Number(data.importance ?? 0),
    useCount: Number(data.useCount ?? 0),
    keywords: Array.isArray(data.keywords) ? (data.keywords as string[]) : [],
    sourceMessageId: (data.sourceMessageId as string | null) ?? null,
    conversationId: (data.conversationId as string | null) ?? null,
    createdAt: data.createdAt ?? null,
    lastUsedAt: data.lastUsedAt ?? null,
    active: data.active !== false,
  };
}

/**
 * 2. Firestore 検索
 * keywords 配列に対する array-contains を keyword ごとに実行し、
 * 結果を id でマージする。(ベクトルDBを使わない無料枠前提の設計)
 */
export async function keywordSearchMemories(
  userId: string,
  keywords: string[],
): Promise<LongTermMemory[]> {
  const db = adminDb();
  const targets = keywords.slice(0, MAX_KEYWORD_QUERIES);
  const merged = new Map<string, LongTermMemory>();

  const runQuery = async (keyword: string) => {
    const snap = await db
      .collection("longTermMemories")
      .where("userId", "==", userId)
      .where("active", "==", true)
      .where("keywords", "array-contains", keyword)
      .limit(20)
      .get();
    return snap.docs;
  };

  const results = await Promise.allSettled(keywords.length > 0 ? targets.map(runQuery) : []);
  for (const result of results) {
    if (result.status !== "fulfilled") {
      console.warn("[memory] keyword query failed", result.reason);
      continue;
    }
    for (const doc of result.value) {
      if (!merged.has(doc.id)) {
        const memory = toMemory(doc.id, doc.data());
        if (memory) merged.set(doc.id, memory);
      }
    }
  }

  return Array.from(merged.values());
}

/** キーワードでヒットしない場合のフォールバック (重要度順) */
export async function importantMemories(userId: string): Promise<LongTermMemory[]> {
  const snap = await adminDb()
    .collection("longTermMemories")
    .where("userId", "==", userId)
    .where("active", "==", true)
    .orderBy("importance", "desc")
    .limit(SEARCH_LIMIT)
    .get();

  return snap.docs
    .map((doc) => toMemory(doc.id, doc.data()))
    .filter((m): m is LongTermMemory => Boolean(m));
}

const RERANK_SYSTEM_PROMPT = `あなたは長期記憶の検索結果を再ランキングする判定器です。
ユーザーの最新発言を理解するために、各記憶がどれだけ役立つかを 0-100 で採点してください。

ルール:
- 発言の話題と直接関係する記憶を高く評価する
- 同じ話題の背景情報 (職業・居住地・進行中プロジェクト) は中程度に評価する
- 無関係な記憶は 30 未満にし、原則として出力に含めない
- 件数は最大10件、relevance の降順で返す
- 与えられた id のみを使い、存在しない id を作らない`;

/**
 * 4. Gemini 再ランキング
 * 失敗した場合は重要度順のまま返す (チャットを止めない)。
 */
export async function rerankMemories(
  query: string,
  candidates: LongTermMemory[],
  limit = CONTEXT_LIMIT,
): Promise<LongTermMemory[]> {
  const fallback = [...candidates].sort((a, b) => b.importance - a.importance).slice(0, limit);
  if (candidates.length <= 1) return fallback;

  const list = candidates
    .slice(0, SEARCH_LIMIT)
    .map((m) => `- id: ${m.id} / category: ${m.category} / importance: ${m.importance} / fact: ${m.fact}`)
    .join("\n");

  try {
    const result = await generateJson<{ ranked: { id: string; relevance: number }[] }>({
      model: UTILITY_MODEL,
      systemInstruction: RERANK_SYSTEM_PROMPT,
      prompt: `# ユーザーの最新発言\n${query}\n\n# 候補記憶\n${list}\n\n# 出力\nJSON のみ`,
      schema: RERANK_SCHEMA,
      temperature: 0.1,
      maxOutputTokens: 1024,
    });

    const byId = new Map(candidates.map((m) => [m.id, m]));
    const ranked = (result.ranked ?? [])
      .filter((r) => r && typeof r.id === "string" && byId.has(r.id))
      .sort((a, b) => (b.relevance ?? 0) - (a.relevance ?? 0))
      .map((r) => byId.get(r.id)!)
      .slice(0, limit);

    return ranked.length > 0 ? ranked : fallback;
  } catch (error) {
    console.warn("[memory] rerank failed, using importance order", error);
    return fallback;
  }
}

/** 採用した記憶の利用統計を更新する (失敗しても致命的ではない) */
export async function touchMemories(memoryIds: string[]): Promise<void> {
  if (memoryIds.length === 0) return;
  const db = adminDb();
  const batch = db.batch();
  for (const id of memoryIds) {
    batch.update(db.collection("longTermMemories").doc(id), {
      useCount: FieldValue.increment(1),
      lastUsedAt: FieldValue.serverTimestamp(),
    });
  }
  try {
    await batch.commit();
  } catch (error) {
    console.warn("[memory] failed to update usage stats", error);
  }
}

export interface RetrievalResult {
  memories: LongTermMemory[];
  keywords: string[];
  /** キーワード検索が0件で重要度フォールバックを使ったか */
  usedFallback: boolean;
}

/**
 * 記憶検索のオーケストレーション
 * 1. キーワード抽出 → 2. Firestore 検索 (上位20件) → 3. 再ランキング → Top10
 */
export async function retrieveRelevantMemories(
  userId: string,
  query: string,
): Promise<RetrievalResult> {
  const keywords = await extractSearchKeywords(query);

  let candidates = keywords.length > 0 ? await keywordSearchMemories(userId, keywords) : [];
  let usedFallback = false;

  if (candidates.length === 0) {
    candidates = await importantMemories(userId);
    usedFallback = candidates.length > 0;
  }

  if (candidates.length === 0) {
    return { memories: [], keywords, usedFallback: false };
  }

  const memories = await rerankMemories(query, candidates);
  return { memories, keywords, usedFallback };
}
