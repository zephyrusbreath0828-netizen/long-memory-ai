"use client";

import { useEffect, useState } from "react";
import { collection, limit, onSnapshot, orderBy, query, where } from "firebase/firestore";

import { useAuth } from "@/hooks/use-auth";
import { getDb } from "@/lib/firebase/client";
import type { Message } from "@/lib/types";

/**
 * 会話内のメッセージをリアルタイム購読する。
 * 直近 200 件を古い順で返す (長期記憶はプロフィール/記憶側で担保するため、
 * 画面表示と直近コンテキストはこの範囲で十分)。
 */
export function useMessages(conversationId: string | null) {
  const { user } = useAuth();
  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user || !conversationId) {
      setMessages([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    const db = getDb();
    const q = query(
      collection(db, "messages"),
      where("conversationId", "==", conversationId),
      where("userId", "==", user.uid),
      orderBy("createdAt", "desc"),
      limit(200),
    );

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        setMessages(
          snapshot.docs
            .map((d) => ({ id: d.id, ...d.data() }) as unknown as Message)
            .reverse(),
        );
        setLoading(false);
      },
      (e) => {
        console.error("[messages] snapshot error", e);
        setError(e.message);
        setLoading(false);
      },
    );

    return () => unsubscribe();
  }, [user, conversationId]);

  return { messages, loading, error };
}
