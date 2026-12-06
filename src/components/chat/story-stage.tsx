"use client";

import { ImageIcon, Settings2, UserRound } from "lucide-react";
import Link from "next/link";

import { cn } from "@/lib/utils";

interface StoryStageProps {
  backgroundImageUrl: string;
  characterImageUrl: string;
  scenarioName: string;
  characterName: string;
  /** 設定ページなどで縮小表示する場合 */
  compact?: boolean;
  className?: string;
}

/**
 * ストーリーのメインビジュアル (画面上部 40% 相当)。
 * 背景画像の上にキャラクター画像を重ね、下部にネームプレートを置く。
 * 画像未設定時は "No Background" / "No Character" のプレースホルダー。
 */
export function StoryStage({
  backgroundImageUrl,
  characterImageUrl,
  scenarioName,
  characterName,
  compact = false,
  className,
}: StoryStageProps) {
  return (
    <div
      className={cn(
        "relative w-full overflow-hidden bg-[#0c0a09]",
        compact
          ? "aspect-[16/10] rounded-xl border"
          : "h-[38dvh] min-h-[200px] max-h-[360px] shrink-0",
        className,
      )}
    >
      {/* 背景 */}
      {backgroundImageUrl ? (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={backgroundImageUrl}
            alt=""
            aria-hidden
            className="absolute inset-0 h-full w-full object-cover"
            loading="eager"
            referrerPolicy="no-referrer"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-black/25" />
        </>
      ) : (
        <div className="absolute inset-0">
          <div className="absolute inset-0 bg-[radial-gradient(120%_80%_at_50%_0%,#2a2118_0%,#0c0a09_70%)]" />
          <div
            aria-hidden
            className="absolute inset-0 opacity-[0.18]"
            style={{
              backgroundImage:
                "linear-gradient(to right, #ffffff22 1px, transparent 1px), linear-gradient(to bottom, #ffffff22 1px, transparent 1px)",
              backgroundSize: "28px 28px",
            }}
          />
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 text-white/45">
            <ImageIcon className="h-5 w-5" />
            <span className="text-[11px] tracking-[0.18em] uppercase">No Background</span>
          </div>
        </div>
      )}

      {/* キャラクター */}
      <div className="absolute inset-x-0 bottom-0 top-3 flex items-end justify-center">
        {characterImageUrl ? (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img
            src={characterImageUrl}
            alt={characterName}
            className="h-full max-h-full w-auto max-w-[78%] object-contain object-bottom drop-shadow-[0_12px_28px_rgba(0,0,0,0.55)]"
            loading="eager"
            referrerPolicy="no-referrer"
          />
        ) : (
          <div className="mb-3 flex flex-col items-center gap-1 rounded-xl border border-dashed border-white/25 px-5 py-4 text-white/45">
            <UserRound className="h-5 w-5" />
            <span className="text-[11px] tracking-[0.18em] uppercase">No Character</span>
          </div>
        )}
      </div>

      {/* ネームプレート */}
      <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 p-3">
        <div className="min-w-0 rounded-xl border border-white/15 bg-black/35 px-3 py-2 backdrop-blur-md">
          <p className="truncate text-[10px] uppercase tracking-[0.16em] text-white/55">
            {scenarioName || "Scenario"}
          </p>
          <p className="truncate text-[15px] font-medium text-white">
            {characterName || "Character"}
          </p>
        </div>

        {!compact && (
          <Link
            href="/settings/story"
            aria-label="ストーリー設定"
            className="rounded-xl border border-white/15 bg-black/35 p-2 text-white/80 backdrop-blur-md transition-colors hover:bg-black/50 hover:text-white"
          >
            <Settings2 className="h-4 w-4" />
          </Link>
        )}
      </div>
    </div>
  );
}
