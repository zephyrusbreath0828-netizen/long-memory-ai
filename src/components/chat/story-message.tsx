"use client";

import { useMemo } from "react";

import { closeDanglingQuote, parseStory } from "@/lib/story/parse";
import { cn } from "@/lib/utils";

function ThinkingDots({ label }: { label?: string }) {
  return (
    <div className="flex items-center gap-2 py-1">
      {label && <span className="text-[11px] tracking-wide text-muted-foreground">{label}</span>}
      <span className="flex items-center gap-1">
        {[0, 1, 2].map((i) => (
          <span
            key={i}
            className="h-1.5 w-1.5 animate-pulse-dot rounded-full bg-muted-foreground"
            style={{ animationDelay: `${i * 0.15}s` }}
          />
        ))}
      </span>
    </div>
  );
}

/**
 * アシスタントのストーリー本文。
 * 地の文はセリフ体で静かに、セリフはガラス質のカードで強調する。
 */
export function StoryAssistantMessage({
  content,
  fallbackName,
  pending = false,
}: {
  content: string;
  fallbackName: string;
  pending?: boolean;
}) {
  const parsed = useMemo(
    () => parseStory(pending ? closeDanglingQuote(content) : content, fallbackName),
    [content, fallbackName, pending],
  );

  if (parsed.segments.length === 0) {
    return <ThinkingDots label={parsed.characterName ?? undefined} />;
  }

  return (
    <div className="animate-fade-in space-y-3">
      <div className="flex items-center gap-2">
        <span className="shrink-0 text-[11px] font-medium tracking-[0.12em] text-muted-foreground">
          {parsed.characterName ?? fallbackName}
        </span>
        <span className="h-px flex-1 bg-gradient-to-r from-border via-border/60 to-transparent" />
      </div>

      {parsed.segments.map((segment, index) =>
        segment.type === "dialogue" ? (
          <div
            key={index}
            className="glass ml-1 rounded-2xl rounded-tl-sm px-4 py-2.5 shadow-sm"
          >
            <p className="story-serif text-[15.5px] leading-[1.9] text-foreground">
              {segment.text}
            </p>
          </div>
        ) : (
          <p
            key={index}
            className="story-serif text-[14.5px] leading-[2] text-foreground/80"
          >
            {segment.text}
          </p>
        ),
      )}

      {pending && (
        <span className="streaming-cursor inline-block h-3.5 w-[2px] align-middle bg-foreground/40" />
      )}
    </div>
  );
}

/** ストーリーモードでのユーザー発言 (主人公の行動・セリフ) */
export function StoryUserMessage({ content, pending }: { content: string; pending?: boolean }) {
  return (
    <div className={cn("flex flex-col items-end gap-1", pending && "opacity-90")}>
      <span className="pr-1 text-[10px] tracking-[0.14em] text-muted-foreground">あなた</span>
      <div className="max-w-[86%] rounded-2xl rounded-br-sm border border-primary/15 bg-primary px-4 py-2.5 text-primary-foreground shadow-sm">
        <p className="whitespace-pre-wrap text-[14.5px] leading-relaxed">{content}</p>
      </div>
    </div>
  );
}
