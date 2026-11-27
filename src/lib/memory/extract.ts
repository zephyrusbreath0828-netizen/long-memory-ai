import { FieldValue } from "firebase-admin/firestore";

import { adminDb } from "@/lib/firebase/admin";
import { EXTRACTION_SCHEMA, generateJson, UTILITY_MODEL } from "@/lib/gemini/client";
import { normalizeKeywords } from "@/lib/memory/keywords";
import {
  MEMORY_CATEGORIES,
  type ExtractedEvent,
  type ExtractedMemory,
  type ExtractionResult,
  type MemoryCategory,
} from "@/lib/types";

const MIN_IMPORTANCE = Number(process.env.MEMORY_MIN_IMPORTANCE ?? 60);

const EXTRACTION_SYSTEM_PROMPT = `あなたは長期記憶の抽出エンジンです。
ユーザーの発言から「将来の会話でもう一度使う価値がある永続的な事実」だけを抽出します。

## 保存するもの
- 居住地・出身地、職業・仕事内容、家族構成、健康状態
- 栽培/飼育している作物・動物、農地や設備の状況、農法
- 進行中のプロジェクト、目標、締め切り、制約条件
- 価値観、好み、苦手なこと、こだわり
- 過去の重要な出来事・経験 (日付があれば events に入れる)

## 保存しないもの
- 一時的な感想、雑談、その場限りの質問
- AI への指示 (「もっと短く」「続けて」など)
- 一般論、推測、ユーザーが言っていないこと
- すでに自明なこと (「今日は天気の話をした」など)

## 出力ルール
- fact は三人称・現在形の短い文 (例: 「香川県でイチゴを栽培している」)
- category は指定の列挙値から1つ
- importance は 0-100。恒久的で今後の判断に影響するものほど高く (80-95)。
  一時的だが有用なものは 60-75。それ未満は出力しない。
- keywords は 2-6 件。名詞・固有名詞。表記ゆれ用に別表記も可 (例: 「イチゴ」「いちご」)
- events は日付を伴う出来事のみ。日付が不明なら date は空文字。無ければ空配列。`;

function sanitizeCategory(value: unknown): MemoryCategory {
  return MEMORY_CATEGORIES.includes(value as MemoryCategory)
    ? (value as MemoryCategory)
    : "other";
}

function sanitizeImportance(value: unknown): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(100, Math.round(n)));
}

/** 既存記憶との重複判定 (正規化した文字列の一致 / 包含で判定) */
function normalizeFact(fact: string): string {
  return fact
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\s\u3000]/g, "")
    .replace(/[、。,.!?！？「」『』（）()\[\]【】:：;；・\-ー~〜"']/g, "");
}

export function isDuplicateFact(fact: string, existing: string[]): boolean {
  const target = normalizeFact(fact);
  if (!target) return true;
  for (const candidate of existing) {
    const normalized = normalizeFact(candidate);
    if (!normalized) continue;
    if (normalized === target) return true;
    if (normalized.includes(target) || target.includes(normalized)) {
      const shorter = Math.min(normalized.length, target.length);
      const longer = Math.max(normalized.length, target.length);
      if (shorter / longer >= 0.8) return true;
    }
  }
  return false;
}

/**
 * 3. 長期記憶抽出
 * ユーザー発言1件を Gemini で分析し、重要度 60 以上の記憶だけを返す。
 */
export async function extractMemories(
  userMessage: string,
  recentContext: string,
): Promise<ExtractionResult> {
  const result = await generateJson<ExtractionResult>({
    model: UTILITY_MODEL,
    systemInstruction: EXTRACTION_SYSTEM_PROMPT,
    prompt: `# 直近の会話 (参考)
${recentContext || "(なし)"}

# 抽出対象のユーザー発言
${userMessage}

# 出力
JSON のみ。保存価値のある事実が無ければ memories: [], events: [] を返す。`,
    schema: EXTRACTION_SCHEMA,
    temperature: 0.1,
    maxOutputTokens: 1024,
  });

  const memories: ExtractedMemory[] = (result.memories ?? [])
    .map((m) => ({
      fact: String(m.fact ?? "").trim(),
      category: sanitizeCategory(m.category),
      importance: sanitizeImportance(m.importance),
      keywords: normalizeKeywords(m.keywords),
    }))
    .filter((m) => m.fact.length >= 4 && m.importance >= MIN_IMPORTANCE)
    .slice(0, 5);

  const events: ExtractedEvent[] = (result.events ?? [])
    .map((e) => ({
      title: String(e.title ?? "").trim(),
      description: String(e.description ?? "").trim(),
      date: e.date && /^\d{4}-\d{2}-\d{2}$/.test(e.date) ? e.date : null,
      category: sanitizeCategory(e.category),
      importance: sanitizeImportance(e.importance),
    }))
    .filter((e) => e.title.length >= 2)
    .slice(0, 3);

  return { memories, events };
}

export interface PersistResult {
  memoryIds: string[];
  eventIds: string[];
  savedFacts: string[];
}

/**
 * 抽出結果を Firestore に保存する。
 * 同一ユーザーの既存記憶と重複するものはスキップする。
 */
export async function persistExtraction(params: {
  userId: string;
  conversationId: string;
  sourceMessageId: string;
  extraction: ExtractionResult;
}): Promise<PersistResult> {
  const { userId, conversationId, sourceMessageId, extraction } = params;
  const db = adminDb();

  const existingSnap = await db
    .collection("longTermMemories")
    .where("userId", "==", userId)
    .limit(500)
    .get();
  const existingFacts = existingSnap.docs.map((d) => String(d.data().fact ?? ""));

  const memoryIds: string[] = [];
  const savedFacts: string[] = [];
  const batch = db.batch();

  for (const memory of extraction.memories) {
    if (isDuplicateFact(memory.fact, [...existingFacts, ...savedFacts])) continue;
    const ref = db.collection("longTermMemories").doc();
    batch.set(ref, {
      userId,
      fact: memory.fact,
      category: memory.category,
      importance: memory.importance,
      useCount: 0,
      keywords: memory.keywords,
      sourceMessageId,
      conversationId,
      createdAt: FieldValue.serverTimestamp(),
      lastUsedAt: null,
      active: true,
    });
    memoryIds.push(ref.id);
    savedFacts.push(memory.fact);
  }

  const eventIds: string[] = [];
  for (const event of extraction.events) {
    const ref = db.collection("events").doc();
    batch.set(ref, {
      userId,
      title: event.title,
      description: event.description,
      date: event.date,
      category: event.category,
      importance: event.importance,
      sourceMessageId,
      conversationId,
      createdAt: FieldValue.serverTimestamp(),
    });
    eventIds.push(ref.id);
  }

  if (memoryIds.length === 0 && eventIds.length === 0) {
    return { memoryIds, eventIds, savedFacts };
  }

  await batch.commit();
  return { memoryIds, eventIds, savedFacts };
}
