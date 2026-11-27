"use client";

import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { MEMORY_CATEGORIES, MEMORY_CATEGORY_LABELS, type LongTermMemory, type MemoryCategory } from "@/lib/types";

interface MemoryDialogProps {
  memory: LongTermMemory | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSave: (patch: {
    fact: string;
    category: MemoryCategory;
    importance: number;
    active: boolean;
  }) => Promise<void>;
}

export function MemoryDialog({ memory, open, onOpenChange, onSave }: MemoryDialogProps) {
  const [fact, setFact] = useState("");
  const [category, setCategory] = useState<MemoryCategory>("other");
  const [importance, setImportance] = useState(70);
  const [active, setActive] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!memory) return;
    setFact(memory.fact);
    setCategory(memory.category);
    setImportance(memory.importance);
    setActive(memory.active);
  }, [memory]);

  const handleSave = async () => {
    if (!memory || !fact.trim()) return;
    setSaving(true);
    try {
      await onSave({ fact: fact.trim(), category, importance, active });
      onOpenChange(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[520px]">
        <DialogHeader>
          <DialogTitle>記憶を編集</DialogTitle>
          <DialogDescription>
            保存された記憶は、次回以降の会話で参照されます。誤りは修正してください。
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="memory-fact">内容</Label>
            <Textarea
              id="fact"
              value={fact}
              onChange={(e) => setFact(e.target.value)}
              rows={3}
              className="resize-none text-[13px]"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label>カテゴリ</Label>
              <Select value={category} onValueChange={(v) => setCategory(v as MemoryCategory)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {MEMORY_CATEGORIES.map((c) => (
                    <SelectItem key={c} value={c}>
                      {MEMORY_CATEGORY_LABELS[c]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label>重要度</Label>
                <span className="text-xs tabular-nums text-muted-foreground">{importance}</span>
              </div>
              <Slider
                value={[importance]}
                min={0}
                max={100}
                step={5}
                onValueChange={(v) => setImportance(v[0] ?? 0)}
                className="pt-2.5"
              />
              <p className="text-[10px] text-muted-foreground">60未満は自動保存されません</p>
            </div>
          </div>

          <div className="flex items-center justify-between rounded-lg border p-3">
            <div>
              <p className="text-sm font-medium">有効</p>
              <p className="text-[11px] text-muted-foreground">
                オフにすると検索・プロンプト投入の対象外になります
              </p>
            </div>
            <Switch checked={active} onCheckedChange={setActive} />
          </div>

          {memory && (
            <div className="rounded-lg bg-muted/50 p-3 text-[11px] leading-relaxed text-muted-foreground">
              <p>参照回数: {memory.useCount}回</p>
              <p className="mt-0.5 break-all">
                キーワード: {memory.keywords.join(" / ") || "（なし）"}
              </p>
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            キャンセル
          </Button>
          <Button onClick={() => void handleSave()} disabled={saving || !fact.trim()}>
            {saving ? "保存中..." : "保存"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
