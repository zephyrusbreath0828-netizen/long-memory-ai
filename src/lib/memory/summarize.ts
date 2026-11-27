import { FieldValue } from "firebase-admin/firestore";

import { adminDb } from "@/lib/firebase/admin";
import { generateJson, SUMMARY_SCHEMA, UTILITY_MODEL } from "@/lib/gemini/client";
import type { Profile } from "@/lib/types";

const SUMMARY_INTERVAL = Number(process.env.SESSION_SUMMARY_INTERVAL ?? 50);

const SUMMARY_SYSTEM_PROMPT = `あなたは会話ログの要約エンジンです。
渡された会話ブロックを、次回以降の会話で文脈として再利用できる形に要約してください。

## 出力
- summary: 400〜600字程度。話題・決定事項・ユーザーの状況変化・未解決の課題を含む。三人称で書く。
- keyTopics: 3〜8件の短いトピック名
- generatedMemories: このブロックで新たに判明した「永続的な事実」を1文ずつ (最大5件)。無ければ空配列。

推測や装飾は加えず、ログに書かれていることだけを要約してください。`;

export async function getProfile(userId: string): Promise<Profile | null> {
  const snap = await adminDb().collection("profiles").doc(userId).get();
  if (!snap.exists) return null;
  const data = snap.data() ?? {};
  return {
    userId,
    residence: String(data.residence ?? ""),
    occupation: String(data.occupation ?? ""),
    hobbies: Array.isArray(data.hobbies) ? (data.hobbies as string[]) : [],
    projects: Array.isArray(data.projects) ? (data.projects as string[]) : [],
    interests: Array.isArray(data.interests) ? (data.interests as string[]) : [],
    updatedAt: data.updatedAt ?? null,
  };
}

export async function getLatestSummary(
  userId: string,
  conversationId: string,
): Promise<string | null> {
  const snap = await adminDb()
    .collection("sessionSummaries")
    .where("userId", "==", userId)
    .where("conversationId", "==", conversationId)
    .orderBy("createdAt", "desc")
    .limit(1)
    .get();

  if (snap.empty) return null;
  const summary = String(snap.docs[0].data().summary ?? "").trim();
  return summary || null;
}

/**
 * 50メッセージごとにセッション要約を生成する。
 * conversation.summarizedUpTo を基準に、未要約のメッセージが閾値以上たまったら実行。
 */
export async function maybeSummarizeSession(params: {
  userId: string;
  conversationId: string;
}): Promise<{ generated: boolean }> {
  const { userId, conversationId } = params;
  const db = adminDb();
  const convRef = db.collection("conversations").doc(conversationId);
  const convSnap = await convRef.get();
  if (!convSnap.exists) return { generated: false };

  const data = convSnap.data() ?? {};
  if (data.userId !== userId) return { generated: false };

  const messageCount = Number(data.messageCount ?? 0);
  const summarizedUpTo = Number(data.summarizedUpTo ?? 0);
  if (messageCount - summarizedUpTo < SUMMARY_INTERVAL) return { generated: false };

  const targetCount = Math.min(SUMMARY_INTERVAL, messageCount - summarizedUpTo);
  const snap = await db
    .collection("messages")
    .where("conversationId", "==", conversationId)
    .where("userId", "==", userId)
    .orderBy("createdAt", "desc")
    .limit(targetCount)
    .get();

  if (snap.size < 10) return { generated: false };

  const messages = snap.docs
    .map((d) => d.data())
    .filter((d) => d.role === "user" || d.role === "assistant")
    .reverse();

  const transcript = messages
    .map((m) => `${m.role === "user" ? "ユーザー" : "AI"}: ${String(m.content ?? "")}`)
    .join("\n");

  const result = await generateJson<{
    summary: string;
    keyTopics: string[];
    generatedMemories: string[];
  }>({
    model: UTILITY_MODEL,
    systemInstruction: SUMMARY_SYSTEM_PROMPT,
    prompt: `# 会話ログ\n${transcript}\n\n# 出力\nJSON のみ`,
    schema: SUMMARY_SCHEMA,
    temperature: 0.2,
    maxOutputTokens: 1536,
  });

  const summary = String(result.summary ?? "").trim();
  if (!summary) return { generated: false };

  await db.collection("sessionSummaries").add({
    userId,
    conversationId,
    summary,
    keyTopics: Array.isArray(result.keyTopics) ? result.keyTopics.slice(0, 8) : [],
    generatedMemories: Array.isArray(result.generatedMemories)
      ? result.generatedMemories.slice(0, 5)
      : [],
    fromMessageCount: summarizedUpTo,
    toMessageCount: summarizedUpTo + messages.length,
    createdAt: FieldValue.serverTimestamp(),
  });

  await convRef.update({
    summarizedUpTo: summarizedUpTo + messages.length,
  });

  return { generated: true };
}

export { SUMMARY_INTERVAL };
