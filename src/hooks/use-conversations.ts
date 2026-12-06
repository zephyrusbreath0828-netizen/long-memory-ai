"use client";

import { useEffect, useMemo, useState } from "react";
import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  where,
} from "firebase/firestore";

import { useAuth } from "@/hooks/use-auth";
import { getDb } from "@/lib/firebase/client";
import { deriveTitle } from "@/lib/utils";
import type { Conversation } from "@/lib/types";

export function useConversations() {
  const { user } = useAuth();
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) {
      setConversations([]);
      setLoading(false);
      return;
    }

    const db = getDb();
    const q = db
      ? // orderBy を付けるため、conversations は lastMessageAt を必ず持つ
        query(
          collection(db, "conversations"),
          where("userId", "==", user.uid),
          orderBy("lastMessageAt", "desc"),
          limit(60),
        )
      : null;

    if (!q) {
      setLoading(false);
      return;
    }

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const items = snapshot.docs.map(
          (d) => ({ id: d.id, ...d.data() }) as unknown as Conversation,
        );
        setConversations(items);
        setLoading(false);
      },
      (e) => {
        console.error("[conversations] snapshot error", e);
        setError(e.message);
        setLoading(false);
      },
    );

    return () => unsubscribe();
  }, [user]);

  const createConversation = async (
    firstMessage: string,
    options?: { storyMode?: boolean },
  ): Promise<string> => {
    if (!user) throw new Error("ログインが必要です。");
    const db = getDb();
    const { addDoc } = await import("firebase/firestore");
    const ref = await addDoc(collection(db, "conversations"), {
      userId: user.uid,
      title: deriveTitle(firstMessage),
      messageCount: 0,
      summarizedUpTo: 0,
      // v1.1: ストーリー表示 (既定 true)。既存ドキュメントには影響しない追加フィールド
      storyMode: options?.storyMode ?? true,
      lastMessageAt: serverTimestamp(),
      createdAt: serverTimestamp(),
    });
    return ref.id;
  };

  const removeConversation = async (conversationId: string) => {
    if (!user) return;
    const { getDocs } = await import("firebase/firestore");
    const db = getDb();
    // メッセージを先に削除 (サブコレクションではないため明示的に)
    const messagesSnap = await getDocs(
      query(
        collection(db, "messages"),
        where("conversationId", "==", conversationId),
        where("userId", "==", user.uid),
        limit(500),
      ),
    );
    await Promise.all(messagesSnap.docs.map((d) => deleteDoc(d.ref)));
    await deleteDoc(doc(db, "conversations", conversationId));
  };

  const current = useMemo(
    () => conversations.find((c) => c.id) ?? null,
    [conversations],
  );

  return { conversations, loading, error, createConversation, removeConversation, current };
}
