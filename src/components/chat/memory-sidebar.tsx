"use client";

import Link from "next/link";
import { ArrowUpRight, BookOpen, CalendarDays, Layers, Sparkles, UserRound } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useMemoryCounts, useRecentMemories } from "@/hooks/use-memories";
import { countProfileFields, useProfile } from "@/hooks/use-profile";
import { MEMORY_CATEGORY_LABELS, MEMORY_CATEGORY_STYLES } from "@/lib/types";
import { cn } from "@/lib/utils";

export function MemorySidebar() {
  const { counts, loading } = useMemoryCounts();
  const { profile } = useProfile();
  const recent = useRecentMemories(5);
  const profileFields = countProfileFields(profile);

  const stats = [
    { label: "長期記憶", value: counts.memories, icon: Sparkles, href: "/memories" },
    { label: "プロフィール", value: profileFields, icon: UserRound, href: "/profile" },
    { label: "イベント", value: counts.events, icon: CalendarDays, href: "/memories" },
    { label: "要約", value: counts.summaries, icon: Layers, href: "/memories" },
  ];

  return (
    <aside className="hidden w-[300px] shrink-0 flex-col border-l bg-card/40 xl:flex">
      <div className="flex h-14 items-center gap-2 border-b px-4">
        <Sparkles className="h-4 w-4" />
        <h2 className="text-sm font-semibold">メモリー</h2>
      </div>

      <div className="scrollbar-thin flex-1 overflow-y-auto p-4">
        <div className="grid grid-cols-2 gap-2">
          {stats.map((stat) => (
            <Link key={stat.label} href={stat.href}>
              <Card className="border-border/60 bg-background/60 p-3 transition-colors hover:bg-accent">
                <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                  <stat.icon className="h-3 w-3" />
                  {stat.label}
                </div>
                <p className="mt-1 text-xl font-semibold tabular-nums">
                  {loading ? "—" : stat.value}
                </p>
              </Card>
            </Link>
          ))}
        </div>

        <div className="mt-6 flex items-center justify-between">
          <h3 className="text-xs font-medium text-muted-foreground">重要度の高い記憶</h3>
          <Link
            href="/memories"
            className="flex items-center gap-0.5 text-[11px] text-muted-foreground hover:text-foreground"
          >
            すべて
            <ArrowUpRight className="h-3 w-3" />
          </Link>
        </div>

        <div className="mt-2 space-y-2">
          {recent.length === 0 ? (
            <p className="rounded-lg border border-dashed p-3 text-[11px] leading-relaxed text-muted-foreground">
              会話を重ねると、重要な情報がここに蓄積されます。
            </p>
          ) : (
            recent.map((memory) => (
              <div key={memory.id} className="rounded-lg border bg-background/60 p-2.5">
                <div className="flex items-center justify-between gap-2">
                  <Badge
                    className={cn(
                      "border-0 px-1.5 py-0 text-[10px] font-normal",
                      MEMORY_CATEGORY_STYLES[memory.category],
                    )}
                  >
                    {MEMORY_CATEGORY_LABELS[memory.category]}
                  </Badge>
                  <span className="text-[10px] tabular-nums text-muted-foreground">
                    {memory.importance}
                  </span>
                </div>
                <p className="mt-1.5 text-[12px] leading-relaxed">{memory.fact}</p>
              </div>
            ))
          )}
        </div>

        <Card className="mt-6 border-dashed bg-transparent p-3">
          <div className="flex items-center gap-1.5 text-[11px] font-medium">
            <BookOpen className="h-3 w-3" />
            記憶はあなたが管理できます
          </div>
          <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
            誤って保存された記憶は、編集・無効化・削除できます。
          </p>
          <Button asChild variant="outline" size="sm" className="mt-2 h-7 w-full text-[11px]">
            <Link href="/memories">記憶を管理</Link>
          </Button>
        </Card>
      </div>
    </aside>
  );
}
