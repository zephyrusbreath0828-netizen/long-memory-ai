import { NextResponse, type NextRequest } from "next/server";
import { FieldValue } from "firebase-admin/firestore";

import { apiErrorResponse, ApiError, requireUser } from "@/lib/auth/server";
import { buildContents, buildStorySystemPrompt, SYSTEM_PROMPT } from "@/lib/chat/prompt";
import { adminDb, isAdminConfigured } from "@/lib/firebase/admin";
import { CHAT_MODEL, gemini } from "@/lib/gemini/client";
import { getLatestSummary, getProfile } from "@/lib/memory/summarize";
import { retrieveRelevantMemories, touchMemories } from "@/lib/memory/search";
import { parseStory } from "@/lib/story/parse";
import { getStorySettings } from "@/lib/story/settings.server";
import type { ChatRequestBody, Message, MessageRole } from "@/lib/types";

export const runtime = "nodejs";
export const maxDuration = 60;

const RECENT_LIMIT = Number(process.env.RECENT_MESSAGE_LIMIT ?? 30);

/**
 * POST /api/chat
 * body: { conversationId, messageId }
 *
 * クライアントが Firestore に書き込んだユーザー発言を起点に、
 *   プロフィール → 長期記憶Top10 → 直近30メッセージ → 最新入力
 * の固定順序で Gemini に渡し、応答を text/plain でストリーミングする。
 *
 * v1.1: conversation.storyMode !== false のとき、ストーリー用システムプロンプトに切り替え、
 *       保存時にキャラクター名 / 情景描写をメッセージへ付与する (既存フィールドは不変)。
 */
export async function POST(req: NextRequest) {
  try {
    if (!isAdminConfigured()) {
      throw new ApiError(500, "server_misconfigured", "サーバの認証情報が未設定です。");
    }

    const user = await requireUser(req);
    const body = (await req.json()) as Partial<ChatRequestBody>;
    const conversationId = body.conversationId?.trim();
    const messageId = body.messageId?.trim();

    if (!conversationId || !messageId) {
      throw new ApiError(400, "bad_request", "conversationId と messageId は必須です。");
    }

    const db = adminDb();
    const convRef = db.collection("conversations").doc(conversationId);
    const convSnap = await convRef.get();
    if (!convSnap.exists || convSnap.data()?.userId !== user.uid) {
      throw new ApiError(404, "conversation_not_found", "会話が見つかりません。");
    }

    const convData = convSnap.data() ?? {};
    // 既存会話 (storyMode 未設定) は v1.1 の既定に合わせてストーリー表示にする
    const storyMode = convData.storyMode !== false;

    const msgSnap = await db.collection("messages").doc(messageId).get();
    const msgData = msgSnap.data();
    if (
      !msgSnap.exists ||
      msgData?.userId !== user.uid ||
      msgData?.conversationId !== conversationId ||
      msgData?.role !== "user"
    ) {
      throw new ApiError(404, "message_not_found", "対象の発言が見つかりません。");
    }

    const latestInput = String(msgData.content ?? "").trim();
    if (!latestInput) {
      throw new ApiError(400, "empty_message", "メッセージが空です。");
    }

    // 1〜3. プロフィール / 長期記憶 (検索→再ランキング) / 会話要約 (+ ストーリー設定)
    const [profile, summary, retrieval, storySettings] = await Promise.all([
      getProfile(user.uid),
      getLatestSummary(user.uid, conversationId),
      retrieveRelevantMemories(user.uid, latestInput),
      storyMode ? getStorySettings(user.uid) : Promise.resolve(null),
    ]);

    // 4. 直近メッセージ (最新入力は別途末尾に付与)
    const historySnap = await db
      .collection("messages")
      .where("conversationId", "==", conversationId)
      .where("userId", "==", user.uid)
      .orderBy("createdAt", "desc")
      .limit(RECENT_LIMIT + 1)
      .get();

    const history: Pick<Message, "role" | "content">[] = historySnap.docs
      .filter((doc) => doc.id !== messageId)
      .map((doc) => ({
        role: (doc.data().role ?? "user") as MessageRole,
        content: String(doc.data().content ?? ""),
      }))
      .reverse()
      .slice(-RECENT_LIMIT);

    // 5. 最新入力を含めた contents を固定順序で構築 (v1.0 から変更なし)
    const contents = buildContents({
      profile,
      memories: retrieval.memories,
      summary,
      history,
      latestInput,
    });

    const usedMemoryIds = retrieval.memories.map((m) => m.id);
    const systemInstruction =
      storyMode && storySettings ? buildStorySystemPrompt(storySettings) : SYSTEM_PROMPT;

    const streamResult = await gemini().models.generateContentStream({
      model: CHAT_MODEL,
      contents,
      config: {
        systemInstruction,
        temperature: storyMode ? 0.95 : 0.85,
        topP: 0.95,
        maxOutputTokens: storyMode ? 2048 : 2048,
      },
    });

    const encoder = new TextEncoder();

    const readable = new ReadableStream<Uint8Array>({
      async start(controller) {
        let fullText = "";
        try {
          for await (const chunk of streamResult) {
            const text = chunk.text ?? "";
            if (!text) continue;
            fullText += text;
            controller.enqueue(encoder.encode(text));
          }
        } catch (error) {
          console.error("[chat] stream error", error);
          const message = "\n\n（応答の生成中にエラーが発生しました。もう一度お試しください。）";
          fullText += message;
          controller.enqueue(encoder.encode(message));
        } finally {
          try {
            if (fullText.trim()) {
              const trimmed = fullText.trim();
              const parsed = storyMode
                ? parseStory(trimmed, storySettings?.characterName)
                : null;

              const assistantRef = db.collection("messages").doc();
              await assistantRef.set({
                userId: user.uid,
                conversationId,
                role: "assistant",
                content: trimmed,
                usedMemoryIds,
                extractedMemoryIds: [],
                // v1.1 追加フィールド (v1.0 のメッセージには存在しない)
                ...(parsed
                  ? {
                      storyMode: true,
                      characterName: parsed.characterName ?? undefined,
                      sceneDescription: parsed.sceneDescription ?? undefined,
                    }
                  : {}),
                createdAt: FieldValue.serverTimestamp(),
              });
              await db.collection("messages").doc(messageId).update({
                usedMemoryIds,
              });
              await convRef.update({
                messageCount: FieldValue.increment(1),
                lastMessageAt: FieldValue.serverTimestamp(),
              });
            }
          } catch (error) {
            console.error("[chat] failed to persist assistant message", error);
          }

          if (usedMemoryIds.length > 0) {
            await touchMemories(usedMemoryIds);
          }

          controller.close();
        }
      },
    });

    return new Response(readable, {
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-store, no-transform",
        "X-Accel-Buffering": "no",
        "X-Memory-Count": String(retrieval.memories.length),
        "X-Story-Mode": storyMode ? "1" : "0",
      },
    });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

export async function GET() {
  return NextResponse.json({ error: "method_not_allowed" }, { status: 405 });
}
