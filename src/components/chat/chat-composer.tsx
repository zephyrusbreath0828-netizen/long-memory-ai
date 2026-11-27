"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowUp, Loader2, Square } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface ChatComposerProps {
  onSend: (text: string) => void | Promise<void>;
  disabled?: boolean;
  isStreaming?: boolean;
  onStop?: () => void;
  placeholder?: string;
}

export function ChatComposer({
  onSend,
  disabled,
  isStreaming,
  onStop,
  placeholder = "メッセージを入力…",
}: ChatComposerProps) {
  const [value, setValue] = useState("");
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 200)}px`;
  }, [value]);

  const submit = async () => {
    const text = value.trim();
    if (!text || disabled || isStreaming) return;
    setValue("");
    await onSend(text);
  };

  return (
    <div className="mx-auto w-full max-w-3xl shrink-0 px-3 pb-[calc(env(safe-area-inset-bottom)+10px)] pt-1 md:px-4 md:pb-5">
      <div
        className={cn(
          "relative flex items-end gap-2 rounded-2xl border bg-card p-1.5 shadow-sm transition-shadow focus-within:shadow-md",
          disabled && "opacity-60",
        )}
      >
        <textarea
          ref={textareaRef}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              void submit();
            }
          }}
          rows={1}
          disabled={disabled}
          placeholder={placeholder}
          enterKeyHint="send"
          className="max-h-[200px] min-h-[40px] flex-1 resize-none bg-transparent px-2.5 py-2 text-base leading-relaxed outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed md:text-[15px]"
        />

        {isStreaming ? (
          <Button size="icon" variant="secondary" onClick={onStop} aria-label="生成を停止">
            <Square className="h-3.5 w-3.5" />
          </Button>
        ) : (
          <Button
            size="icon"
            onClick={() => void submit()}
            disabled={!value.trim() || disabled}
            aria-label="送信"
          >
            {disabled ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowUp className="h-4 w-4" />}
          </Button>
        )}
      </div>
      <p className="mt-1.5 hidden text-center text-[11px] text-muted-foreground sm:block">
        応答は保存され、重要な情報は長期記憶に抽出されます。
      </p>
    </div>
  );
}
