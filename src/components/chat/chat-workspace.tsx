"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { collection, doc, increment, serverTimestamp, setDoc } from "firebase/firestore";
import { toast } from "sonner";
import { BookOpen, MessageSquare, Settings2 } from "lucide-react";
import Link from "next/link";

import { ChatComposer } from "@/components/chat/chat-composer";
import { MessageBubble, TypingIndicator, type DisplayMessage } from "@/components/chat/message-bubble";
import { MemorySidebar } from "@/components/chat/memory-sidebar";
import { StoryAssistantMessage, StoryUserMessage } from "@/components/chat/story-message";
import { StoryStage } from "@/components/chat/story-stage";
import { MobileMemoryButton, MobileMenuButton } from "@/components/layout/app-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/use-auth";
import { useConversations } from "@/hooks/use-conversations";
import { useMessages } from "@/hooks/use-messages";
import { useProfile } from "@/hooks/use-profile";
import { useStorySettings } from "@/hooks/use-story-settings";
import { authFetch, parseApiError } from "@/lib/api/client";
import { getDb } from "@/lib/firebase/client";
import { APP_CHANNEL, APP_VERSION_LABEL } from "@/lib/version";
import { cn, deriveTitle } from "@/lib/utils";

const SUGGESTIONS = [
  "香川県でイチゴを栽培しています。土づくりの改善点を教えてください。",
  "来月から新しいプロジェクトを始めます。計画の立て方を相談したいです。",
  "最近、朝の作業がつらくて。生活リズムを見直したいです。",
];

export function ChatWorkspace({ conversationId }: { conversationId?: string }) {
  const { user } = useAuth();
  const { conversations, createConversation } = useConversations();
  const { profile } = useProfile();
  const { settings: storySettings } = useStorySettings();

  const [activeId, setActiveId] = useState<string | null>(conversationId ?? null);
  const [optimistic, setOptimistic] = useState<DisplayMessage[]>([]);
  const [streamingText, setStreaming] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [storyMode, setStoryMode] = useState(true);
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

  // 会話ドキュメントの storyMode を反映 (未設定 = v1.1 既定の true)
  useEffect(() => {
    if (!conversation) return;
    setStoryMode(conversation.storyMode !== false);
  }, [conversation?.id, conversation?.storyMode]); // eslint-disable-line react-hooks/exhaustive-deps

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

  const toggleStoryMode = useCallback(async () => {
    const next = !storyMode;
    setStoryMode(next);
    if (activeId) {
      try {
        await setDoc(doc(getDb(), "conversations", activeId), { storyMode: next }, { merge: true });
      } catch (error) {
        console.error("[chat] failed to persist storyMode", error);
        setStoryMode(!next);
        toast.error("表示モードの保存に失敗しました");
      }
    }
  }, [storyMode, activeId]);

  const handleSend = useCallback(
    async (text: string) => {
      if (!user) return;
      setSending(true);

      try {
        let convId = activeId;
        if (!convId) {
          convId = await createConversation(deriveTitle(text), { storyMode });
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

        // 記憶抽出は応答をブロックしない (v1.0 から変更なし)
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
    [user, activeId, createConversation, storyMode],
  );

  const isStreaming = streamingText !== null;
  const characterName = storySettings.characterName;
  const scenarioName = storySettings.scenarioName;

  return (
    <div className="flex min-h-0 flex-1">
      <div className="flex min-w-0 flex-1 flex-col">
        {/* ---------------------------- Header ---------------------------- */}
        <header className="flex h-14 shrink-0 items-center gap-1 border-b px-1.5 md:px-6">
          <MobileMenuButton />

          <div className="min-w-0 flex-1 pl-1">
            {storyMode ? (
              <>
                <h1 className="truncate text-[13px] font-medium leading-tight">
                  {scenarioName}
                </h1>
                <p className="truncate text-[11px] leading-tight text-muted-foreground">
                  {characterName}
                </p>
              </>
            ) : (
              <>
                <h1 className="truncate text-sm font-medium">
                  {conversation?.title ?? (activeId ? "会話" : "新しい会話")}
                </h1>
                <p className="truncate text-[11px] text-muted-foreground">
                  {conversation
                    ? `${conversation.messageCount}メッセージ`
                    : "最初のメッセージから記憶が始まります"}
                </p>
              </>
            )}
          </div>

          <Button
            variant="ghost"
            size="icon"
            onClick={() => void toggleStoryMode()}
            aria-label={storyMode ? "通常チャット表示に切り替え" : "ストーリー表示に切り替え"}
            title={storyMode ? "通常チャット表示" : "ストーリー表示"}
            className="h-9 w-9 shrink-0 text-muted-foreground"
          >
            {storyMode ? <MessageSquare className="h-4 w-4" /> : <BookOpen className="h-4 w-4" />}
          </Button>

          <Link
            href="/settings/story"
            aria-label="ストーリー設定"
            className="hidden h-9 w-9 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground md:inline-flex"
          >
            <Settings2 className="h-4 w-4" />
          </Link>

          <MobileMemoryButton className="-mr-0.5" />
        </header>

        {/* ------------------------ Main visual (40%) ---------------------- */}
        {storyMode && (
          <StoryStage
            backgroundImageUrl={storySettings.backgroundImageUrl}
            characterImageUrl={storySettings.characterImageUrl}
            scenarioName={scenarioName}
            characterName={characterName}
          />
        )}

        {/* --------------------------- Story log --------------------------- */}
        <div
          className={cn(
            "scrollbar-thin min-h-0 flex-1 overflow-y-auto overscroll-contain",
            storyMode && "bg-gradient-to-b from-background to-muted/30",
          )}
        >
          {displayMessages.length === 0 && !loading ? (
            storyMode ? (
              <StoryIntro
                characterName={characterName}
                scenarioName={scenarioName}
                onPick={(text) => void handleSend(text)}
                disabled={sending}
              />
            ) : (
              <EmptyState
                name={profile?.residence ? profile.residence : null}
                onPick={(text) => void handleSend(text)}
                disabled={sending}
              />
            )
          ) : storyMode ? (
            <div className="mx-auto w-full max-w-2xl space-y-6 px-4 py-5">
              {displayMessages.map((message, index) =>
                message.role === "user" ? (
                  <StoryUserMessage key={message.id} content={message.content} pending={message.pending} />
                ) : (
                  <div key={message.id}>
                    {index > 0 && <SceneDivider />}
                    <StoryAssistantMessage
                      content={message.content}
                      fallbackName={characterName}
                    />
                  </div>
                ),
              )}

              {streamingText !== null && (
                <div>
                  <SceneDivider />
                  <StoryAssistantMessage
                    content={streamingText}
                    fallbackName={characterName}
                    pending
                  />
                </div>
              )}

              {sending && streamingText === null && (
                <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
                  <span className="h-px w-6 bg-border" />
                  {characterName}が言葉を探しています
                </div>
              )}
              <div ref={bottomRef} className="h-1" />
            </div>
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

        {/* --------------------------- Composer ---------------------------- */}
        <ChatComposer
          onSend={handleSend}
          disabled={sending && !isStreaming}
          isStreaming={isStreaming}
          onStop={handleStop}
          placeholder={storyMode ? "あなたの行動・セリフを入力…" : "メッセージを入力…"}
        />

        <p className="shrink-0 pb-[calc(env(safe-area-inset-bottom)+2px)] text-center text-[10px] tracking-wide text-muted-foreground/70">
          {APP_VERSION_LABEL} · {APP_CHANNEL}
        </p>
      </div>

      <MemorySidebar />
    </div>
  );
}

function SceneDivider() {
  return (
    <div className="mb-4 flex items-center gap-3" aria-hidden>
      <span className="h-px flex-1 bg-gradient-to-r from-transparent via-border to-transparent" />
      <span className="text-[10px] tracking-[0.3em] text-muted-foreground/60">◆</span>
      <span className="h-px flex-1 bg-gradient-to-r from-transparent via-border to-transparent" />
    </div>
  );
}

function StoryIntro({
  characterName,
  scenarioName,
  onPick,
  disabled,
}: {
  characterName: string;
  scenarioName: string;
  onPick: (text: string) => void;
  disabled?: boolean;
}) {
  return (
    <div className="mx-auto flex min-h-full w-full max-w-2xl flex-col justify-center px-5 py-8">
      <p className="text-[10px] uppercase tracking-[0.28em] text-muted-foreground">
        {scenarioName}
      </p>
      <h2 className="story-serif mt-3 text-[19px] leading-[1.9] tracking-tight">
        物語はまだ始まっていない。
      </h2>
      <p className="story-serif mt-2 text-[14px] leading-[2] text-muted-foreground">
        あなたの言葉が、{characterName}の次の表情を決めます。
        <br />
        行動でも、セリフでも、ひとことでも構いません。
      </p>

      <div className="mt-7 space-y-2">
        {SUGGESTIONS.map((text) => (
          <button
            key={text}
            onClick={() => onPick(text)}
            disabled={disabled}
            className="glass w-full rounded-xl px-3.5 py-3 text-left text-[13px] leading-relaxed transition-colors active:bg-accent disabled:opacity-50"
          >
            {text}
          </button>
        ))}
      </div>

      <p className="mt-6 text-[10px] text-muted-foreground">
        背景・キャラクター・シナリオ名は{" "}
        <Link href="/settings/story" className="underline underline-offset-2">
          ストーリー設定
        </Link>{" "}
        から変更できます。
      </p>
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

/* Badge は将来のステータス表示用に保持 (未使用警告の抑止) */
void Badge;
