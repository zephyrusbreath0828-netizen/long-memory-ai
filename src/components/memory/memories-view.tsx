"use client";

import { useMemo, useState } from "react";
import { Search, Sparkles, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { MemoryDialog } from "@/components/memory/memory-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import {
  deleteMemory,
  setMemoryActive,
  updateMemory,
  useMemories,
  useMemoryCounts,
} from "@/hooks/use-memories";
import {
  MEMORY_CATEGORIES,
  MEMORY_CATEGORY_LABELS,
  MEMORY_CATEGORY_STYLES,
  type LongTermMemory,
  type MemoryCategory,
} from "@/lib/types";
import { cn, formatRelativeTime } from "@/lib/utils";

/**
 * 記憶管理ビュー。
 * variant="page"  … 全画面 (/memories)
 * variant="sheet" … モバイルの右ドロワー内
 */
export function MemoriesView({ variant = "page" }: { variant?: "page" | "sheet" }) {
  const { memories, loading } = useMemories(500);
  const { counts } = useMemoryCounts();
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<MemoryCategory | "all">("all");
  const [onlyActive, setOnlyActive] = useState(false);
  const [editing, setEditing] = useState<LongTermMemory | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return memories.filter((m) => {
      if (onlyActive && !m.active) return false;
      if (category !== "all" && m.category !== category) return false;
      if (!q) return true;
      return (
        m.fact.toLowerCase().includes(q) ||
        m.keywords.some((k) => k.toLowerCase().includes(q))
      );
    });
  }, [memories, query, category, onlyActive]);

  const handleSave = async (patch: {
    fact: string;
    category: MemoryCategory;
    importance: number;
    active: boolean;
  }) => {
    if (!editing) return;
    await updateMemory(editing.id, patch);
    toast.success("記憶を更新しました");
  };

  const handleDelete = async (memory: LongTermMemory) => {
    if (!window.confirm("この記憶を完全に削除します。よろしいですか？")) return;
    try {
      await deleteMemory(memory.id);
      toast.success("記憶を削除しました");
    } catch (e) {
      console.error(e);
      toast.error("削除に失敗しました");
    }
  };

  const handleToggle = async (memory: LongTermMemory, active: boolean) => {
    try {
      await setMemoryActive(memory.id, active);
      toast.success(active ? "記憶を有効化しました" : "記憶を無効化しました");
    } catch (e) {
      console.error(e);
      toast.error("更新に失敗しました");
    }
  };

  const isSheet = variant === "sheet";

  return (
    <div className={cn("flex min-h-0 flex-1 flex-col", isSheet && "h-full")}>
      {!isSheet && (
        <header className="flex h-14 shrink-0 items-center justify-between border-b px-4 md:px-6">
          <div>
            <h1 className="text-sm font-medium">記憶</h1>
            <p className="text-[11px] text-muted-foreground">
              長期記憶 {counts.memories}件 (有効 {counts.activeMemories}) · イベント{" "}
              {counts.events} · 要約 {counts.summaries}
            </p>
          </div>
        </header>
      )}

      <div className="scrollbar-thin min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <div className={cn("mx-auto w-full", isSheet ? "max-w-none p-3" : "max-w-4xl px-4 py-6 md:px-6")}>
          {isSheet && (
            <p className="mb-3 text-[11px] text-muted-foreground">
              記憶 {counts.memories} · 有効 {counts.activeMemories} · イベント {counts.events} ·
              要約 {counts.summaries}
            </p>
          )}

          <div className={cn("flex gap-2", isSheet ? "flex-col" : "flex-col sm:flex-row sm:items-center")}>
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="記憶を検索"
                className="pl-9"
                inputMode="search"
              />
            </div>

            <div className={cn("flex gap-2", isSheet && "flex-wrap")}>
              <Select
                value={category}
                onValueChange={(v) => setCategory(v as MemoryCategory | "all")}
              >
                <SelectTrigger className={cn(isSheet ? "flex-1" : "w-full sm:w-[170px]")}>
                  <SelectValue placeholder="カテゴリ" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">すべて</SelectItem>
                  {MEMORY_CATEGORIES.map((c) => (
                    <SelectItem key={c} value={c}>
                      {MEMORY_CATEGORY_LABELS[c]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <label className="flex shrink-0 items-center gap-2 whitespace-nowrap px-1 text-xs text-muted-foreground">
                <Switch checked={onlyActive} onCheckedChange={setOnlyActive} />
                有効のみ
              </label>
            </div>
          </div>

          <p className="mt-3 text-[11px] text-muted-foreground">{filtered.length}件を表示</p>

          {loading ? (
            <div className="mt-3 space-y-2">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="h-20 animate-pulse rounded-xl bg-muted/60" />
              ))}
            </div>
          ) : filtered.length === 0 ? (
            <Card className="mt-3 border-dashed bg-transparent p-8 text-center">
              <Sparkles className="mx-auto h-5 w-5 text-muted-foreground" />
              <p className="mt-3 text-sm font-medium">記憶がありません</p>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                会話で自己紹介や近況を話すと、
                <br className="sm:hidden" />
                重要な情報が自動で保存されます。
              </p>
            </Card>
          ) : (
            <ul className="mt-3 space-y-2">
              {filtered.map((memory) => (
                <li key={memory.id}>
                  <Card className={cn("p-3.5 transition-colors", !memory.active && "opacity-60")}>
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge
                        className={cn(
                          "border-0 text-[10px] font-normal",
                          MEMORY_CATEGORY_STYLES[memory.category],
                        )}
                      >
                        {MEMORY_CATEGORY_LABELS[memory.category]}
                      </Badge>
                      <span className="text-[10px] text-muted-foreground">
                        重要度 {memory.importance} · 参照 {memory.useCount}回 ·{" "}
                        {formatRelativeTime(memory.createdAt)}
                      </span>
                      {!memory.active && (
                        <Badge variant="outline" className="text-[10px] font-normal">
                          無効
                        </Badge>
                      )}
                    </div>

                    <p className="mt-2 text-sm leading-relaxed">{memory.fact}</p>

                    {memory.keywords.length > 0 && (
                      <p className="mt-1.5 line-clamp-2 text-[10px] text-muted-foreground">
                        {memory.keywords.join(" · ")}
                      </p>
                    )}

                    <div className="mt-2.5 flex items-center justify-between gap-2 border-t pt-2">
                      <label className="flex items-center gap-1.5 text-[10px] text-muted-foreground">
                        <Switch
                          checked={memory.active}
                          onCheckedChange={(v) => void handleToggle(memory, v)}
                          aria-label="有効切替"
                        />
                        有効
                      </label>
                      <div className="flex items-center gap-1">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            setEditing(memory);
                            setDialogOpen(true);
                          }}
                          className="h-7 px-2 text-[11px]"
                        >
                          編集
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 text-muted-foreground hover:text-destructive"
                          onClick={() => void handleDelete(memory)}
                          aria-label="削除"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>
                  </Card>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <MemoryDialog
        memory={editing}
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        onSave={handleSave}
      />
    </div>
  );
}
