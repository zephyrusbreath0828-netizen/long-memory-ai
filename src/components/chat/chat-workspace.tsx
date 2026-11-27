"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { collection, doc, increment, serverTimestamp, setDoc } from "firebase/firestore";
import { toast } from "sonner";
import { Sparkles } from "lucide-react";

import { ChatComposer } from "@/components/chat/chat-composer";
import { MessageBubble, TypingIndicator, type DisplayMessage } from "@/components/chat/message-bubble";
import { MemorySidebar } from "@/components/chat/memory-sidebar";
import { MobileMemoryButton, MobileMenuButton } from "@/components/layout/app-shell";
import { Badge } from "@/components/ui/badge";
import { useAuth } from "@/hooks/use-auth";
import { useConversations } from "@/hooks/use-conversations";
import { useMessages } from "@/hooks/use-messages";
import { useProfile } from "@/hooks/use-profile";
import { authFetch, parseApiError } from "@/lib/api/client";
import { getDb } from "@/lib/firebase/client";
import { deriveTitle } from "@/lib/utils";

const SUGGESTIONS = [
  "香川県でイチゴを栽培しています。土づくりの改善点を教えてください。",
  "来月から新しいプロジェクトを始めます。計画の立て方を相談したいです。",
  "最近、朝の作業がつらくて。生活リズムを見直したいです。",
];

export function ChatWorkspace({ conversationId }: { conversationId?: string }) {
  const { user } = useAuth();
  const { conversations, createConversation } = useConversations();
  const { profile } = useProfile();

  const [activeId, setActiveId] = useState<string | null>(conversationId ?? null);
  const [optimistic, setOptimistic] = useState<DisplayMessage[]>([]);
  const [streamingText, setStreaming] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  const { messages, loading } = useMessages(activeId);

  useEffect(() => {
    setActiveId(conversationId ?? null);
  }, [conversationId]);

  const conversation = useMemo(
    () => conversations.find((c) => c.id === activeId) ?? null,
    [conversations, activeId],
  );

  const displayMessages: DisplayMessage[] = useMemo(() => {
    const persisted: DisplayMessage[] = messages
      .filter((m) => m.role === "user" || m.role === "assistant")
      .map((m) => ({ id: m.id, role: m.role as "user" | "assistant", content: m.content }));
    const persistedIds = new Set(persisted.map((m) => m.id));
    const pending = optimistic.filter((m) => !persistedIds.has(m.id));
    return [...persisted, ...pending];
  }, [messages, optimistic]);

  useEffect(() => {
    if (optimistic.length === 0) return;
    const ids = new Set(messages.map((m) => m.id));
    setOptimistic((prev) => prev.filter((m) => !ids.has(m.id)));
  }, [messages, optimistic.length]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [displayMessages.length, streamingText]);

  const handleStop = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    setStreaming(null);
    setSending(false);
  }, []);

  const handleSend = useCallback(
    async (text: string) => {
      if (!user) return;
      setSending(true);

      try {
        let convId = activeId;
        if (!convId) {
          convId = await createConversation(deriveTitle(text));
          setActiveId(convId);
          window.history.replaceState(null, "", `/chat/${convId}`);
        }

        const msgRef = doc(collection(getDb(), "messages"));
        setOptimistic((prev) => [
          ...prev,
          { id: msgRef.id, role: "user", content: text, pending: true },
        ]);

        await setDoc(msgRef, {
          userId: user.uid,
          conversationId: convId,
          role: "user",
          content: text,
          usedMemoryIds: [],
          extractedMemoryIds: [],
          createdAt: serverTimestamp(),
        });

        await setDoc(
          doc(getDb(), "conversations", convId),
          { messageCount: increment(1), lastMessageAt: serverTimestamp() },
          { merge: true },
        );

        const controller = new AbortController();
        abortRef.current = controller;
        setStreaming("");

        const response = await authFetch("/api/chat", {
          method: "POST",
          body: JSON.stringify({ conversationId: convId, messageId: msgRef.id }),
          signal: controller.signal,
        });

        if (!response.ok || !response.body) {
          throw new Error(await parseApiError(response));
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let acc = "";

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          acc += decoder.decode(value, { stream: true });
          setStreaming(acc);
        }
        setStreaming(null);

        // 記憶抽出は応答をブロックしない (バックグラウンドで実行)
        void authFetch("/api/memory/extract", {
          method: "POST",
          body: JSON.stringify({ conversationId: convId, messageId: msgRef.id }),
        })
          .then(async (res) => {
            if (!res.ok) return;
            const data = (await res.json()) as { memoryCount?: number };
            if (data.memoryCount && data.memoryCount > 0) {
              toast.success(`記憶を${data.memoryCount}件保存しました`, { duration: 2500 });
            }
          })
          .catch((e) => console.warn("[memory] extract request failed", e));
      } catch (error) {
        if ((error as Error)?.name === "AbortError") return;
        console.error("[chat] send failed", error);
        toast.error(
          error instanceof Error
            ? error.message
            : "送信に失敗しました。時間をおいて再度お試しください。",
        );
        setStreaming(null);
      } finally {
        setSending(false);
      }
    },
    [user, activeId, createConversation],
  );

  const isStreaming = streamingText !== null;

  return (
    <div className="flex min-h-0 flex-1">
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 shrink-0 items-center gap-1 border-b px-1.5 md:px-6">
          <MobileMenuButton />

          <div className="min-w-0 flex-1 pl-1">
            <h1 className="truncate text-sm font-medium">
              {conversation?.title ?? (activeId ? "会話" : "新しい会話")}
            </h1>
            <p className="truncate text-[11px] text-muted-foreground">
              {conversation
                ? `${conversation.messageCount}メッセージ`
                : "最初のメッセージから記憶が始まります"}
            </p>
          </div>

          <Badge variant="outline" className="hidden shrink-0 gap-1 text-[10px] font-normal sm:inline-flex">
            <Sparkles className="h-3 w-3" />
            長期記憶
          </Badge>
          <MobileMemoryButton className="-mr-0.5" />
        </header>

        <div className="scrollbar-thin min-h-0 flex-1 overflow-y-auto overscroll-contain">
          {displayMessages.length === 0 && !loading ? (
            <EmptyState
              name={profile?.residence ? profile.residence : null}
              onPick={(text) => void handleSend(text)}
              disabled={sending}
            />
          ) : (
            <div className="mx-auto w-full max-w-3xl space-y-6 px-4 py-5">
              {displayMessages.map((message) => (
                <MessageBubble key={message.id} message={message} />
              ))}
              {streamingText !== null && (
                <MessageBubble
                  message={{
                    id: "streaming",
                    role: "assistant",
                    content: streamingText,
                    pending: true,
                  }}
                />
              )}
              {sending && streamingText === null && <TypingIndicator />}
              <div ref={bottomRef} className="h-1" />
            </div>
          )}
        </div>

        <ChatComposer
          onSend={handleSend}
          disabled={sending && !isStreaming}
          isStreaming={isStreaming}
          onStop={handleStop}
        />
      </div>

      <MemorySidebar />
    </div>
  );
}

function EmptyState({
  name,
  onPick,
  disabled,
}: {
  name: string | null;
  onPick: (text: string) => void;
  disabled?: boolean;
}) {
  return (
    <div className="flex min-h-full flex-col items-center justify-center px-5 py-10">
      <div className="w-full max-w-xl">
        <h2 className="text-balance text-[22px] font-semibold leading-snug tracking-tight sm:text-2xl">
          こんにちは{name ? `、${name}での暮らしについて` : ""}
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          話してくれたことの中から、長く覚えておくべきことを自動で記憶します。
          まずは自己紹介からでも構いません。
        </p>

        <div className="mt-7 space-y-2">
          {SUGGESTIONS.map((text) => (
            <button
              key={text}
              onClick={() => onPick(text)}
              disabled={disabled}
              className="w-full rounded-xl border bg-card p-3 text-left text-[13px] leading-relaxed transition-colors active:bg-accent disabled:opacity-50"
            >
              {text}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
