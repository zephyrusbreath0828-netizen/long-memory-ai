import { NextResponse, type NextRequest } from "next/server";
import { FieldValue } from "firebase-admin/firestore";

import { apiErrorResponse, ApiError, requireUser } from "@/lib/auth/server";
import { adminDb } from "@/lib/firebase/admin";
import { extractMemories, persistExtraction } from "@/lib/memory/extract";
import { maybeSummarizeSession } from "@/lib/memory/summarize";

export const runtime = "nodejs";
export const maxDuration = 60;

/**
 * POST /api/memory/extract
 * body: { conversationId, messageId }
 *
 * ユーザー発言を Gemini で分析し、重要度 60 以上の長期記憶と、
 * 日付を持つイベントを Firestore に保存する。
 * 併せて 50 メッセージごとのセッション要約を必要に応じて生成する。
 */
export async function POST(req: NextRequest) {
  try {
    const user = await requireUser(req);
    const body = (await req.json()) as {
      conversationId?: string;
      messageId?: string;
    };
    const conversationId = body.conversationId?.trim();
    const messageId = body.messageId?.trim();
    if (!conversationId || !messageId) {
      throw new ApiError(400, "bad_request", "conversationId と messageId は必須です。");
    }

    const db = adminDb();
    const [convSnap, msgSnap] = await Promise.all([
      db.collection("conversations").doc(conversationId).get(),
      db.collection("messages").doc(messageId).get(),
    ]);

    if (!convSnap.exists || convSnap.data()?.userId !== user.uid) {
      throw new ApiError(404, "conversation_not_found", "会話が見つかりません。");
    }
    const msgData = msgSnap.data();
    if (
      !msgSnap.exists ||
      msgData?.userId !== user.uid ||
      msgData?.conversationId !== conversationId ||
      msgData?.role !== "user"
    ) {
      throw new ApiError(404, "message_not_found", "対象の発言が見つかりません。");
    }

    const content = String(msgData.content ?? "").trim();
    if (!content) {
      throw new ApiError(400, "empty_message", "メッセージが空です。");
    }

    // 直前の数往復を文脈として渡す (代名詞の解決に使う)
    const contextSnap = await db
      .collection("messages")
      .where("conversationId", "==", conversationId)
      .where("userId", "==", user.uid)
      .orderBy("createdAt", "desc")
      .limit(6)
      .get();
    const recentContext = contextSnap.docs
      .filter((doc) => doc.id !== messageId)
      .map((doc) => {
        const data = doc.data();
        return `${data.role === "user" ? "ユーザー" : "AI"}: ${String(data.content ?? "")}`;
      })
      .reverse()
      .join("\n");

    let saved: Awaited<ReturnType<typeof persistExtraction>> = {
      memoryIds: [],
      eventIds: [],
      savedFacts: [],
    };
    let failed = false;

    try {
      const extraction = await extractMemories(content, recentContext);
      saved = await persistExtraction({
        userId: user.uid,
        conversationId,
        sourceMessageId: messageId,
        extraction,
      });
    } catch (error) {
      console.error("[memory] extraction failed", error);
      failed = true;
    }

    if (saved.memoryIds.length > 0) {
      await db.collection("messages").doc(messageId).update({
        extractedMemoryIds: FieldValue.arrayUnion(...saved.memoryIds),
      });
    }

    let summaryGenerated = false;
    try {
      const result = await maybeSummarizeSession({ userId: user.uid, conversationId });
      summaryGenerated = result.generated;
    } catch (error) {
      console.error("[memory] summary generation failed", error);
    }

    return NextResponse.json({
      ok: !failed,
      savedMemories: saved.savedFacts,
      memoryCount: saved.memoryIds.length,
      eventCount: saved.eventIds.length,
      summaryGenerated,
    });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
