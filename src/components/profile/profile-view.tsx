"use client";

import { useEffect, useState } from "react";
import { Plus, X } from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useProfile } from "@/hooks/use-profile";
import { cn, formatDateTime } from "@/lib/utils";

/**
 * プロフィール編集ビュー。
 * variant="page"  … 全画面 (/profile)
 * variant="sheet" … モバイルの右ドロワー内
 */
export function ProfileView({ variant = "page" }: { variant?: "page" | "sheet" }) {
  const { profile, loading, saveProfile } = useProfile();
  const [residence, setResidence] = useState("");
  const [occupation, setOccupation] = useState("");
  const [hobbies, setHobbies] = useState<string[]>([]);
  const [projects, setProjects] = useState<string[]>([]);
  const [interests, setInterests] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    if (!profile) return;
    setResidence(profile.residence);
    setOccupation(profile.occupation);
    setHobbies(profile.hobbies);
    setProjects(profile.projects);
    setInterests(profile.interests);
    setDirty(false);
  }, [profile]);

  const handleSave = async () => {
    setSaving(true);
    try {
      await saveProfile({ residence, occupation, hobbies, projects, interests });
      toast.success("プロフィールを保存しました");
      setDirty(false);
    } catch (e) {
      console.error(e);
      toast.error("保存に失敗しました");
    } finally {
      setSaving(false);
    }
  };

  const isSheet = variant === "sheet";

  return (
    <div className={cn("flex min-h-0 flex-1 flex-col", isSheet && "h-full")}>
      {!isSheet && (
        <header className="flex h-14 shrink-0 items-center justify-between border-b px-4 md:px-6">
          <div>
            <h1 className="text-sm font-medium">プロフィール</h1>
            <p className="text-[11px] text-muted-foreground">
              ここに書いた内容は毎回の会話でAIに渡されます
            </p>
          </div>
          {profile?.updatedAt && (
            <span className="hidden text-[11px] text-muted-foreground sm:block">
              最終更新 {formatDateTime(profile.updatedAt)}
            </span>
          )}
        </header>
      )}

      <div className="scrollbar-thin min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <div className={cn("mx-auto w-full", isSheet ? "p-3" : "max-w-2xl px-4 py-6 md:px-6")}>
          <Card className={cn(isSheet && "border-0 bg-transparent shadow-none")}>
            {!isSheet && (
              <CardHeader>
                <CardTitle className="text-base">基本情報</CardTitle>
                <CardDescription>
                  検索対象ではなく、プロンプトに常に含まれる情報です。
                </CardDescription>
              </CardHeader>
            )}
            <CardContent className={cn("space-y-5", isSheet && "p-0")}>
              <div className="space-y-1.5">
                <Label htmlFor="residence">居住地</Label>
                <Input
                  id="residence"
                  value={residence}
                  onChange={(e) => {
                    setResidence(e.target.value);
                    setDirty(true);
                  }}
                  placeholder="例: 香川県高松市"
                  disabled={loading}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="occupation">職業</Label>
                <Input
                  id="occupation"
                  value={occupation}
                  onChange={(e) => {
                    setOccupation(e.target.value);
                    setDirty(true);
                  }}
                  placeholder="例: イチゴ農家 (家族経営)"
                  disabled={loading}
                />
              </div>

              <TagField
                label="趣味"
                hint="Enter で追加"
                values={hobbies}
                onChange={(v) => {
                  setHobbies(v);
                  setDirty(true);
                }}
                placeholder="例: 家庭菜園"
              />

              <TagField
                label="関心事"
                hint="最近気になっていること"
                values={interests}
                onChange={(v) => {
                  setInterests(v);
                  setDirty(true);
                }}
                placeholder="例: 有機農業"
              />

              <TagField
                label="開発中プロジェクト"
                hint="進行中の取り組み"
                values={projects}
                onChange={(v) => {
                  setProjects(v);
                  setDirty(true);
                }}
                placeholder="例: 6次産業化"
              />

              <div className="flex items-center justify-end gap-2 border-t pt-4">
                <Button
                  variant="ghost"
                  onClick={() => {
                    if (!profile) return;
                    setResidence(profile.residence);
                    setOccupation(profile.occupation);
                    setHobbies(profile.hobbies);
                    setInterests(profile.interests);
                    setProjects(profile.projects);
                    setDirty(false);
                  }}
                  disabled={!dirty || saving}
                >
                  元に戻す
                </Button>
                <Button onClick={() => void handleSave()} disabled={saving || loading || !dirty}>
                  {saving ? "保存中..." : "保存する"}
                </Button>
              </div>
            </CardContent>
          </Card>

          {!isSheet && (
            <p className="mt-4 text-[11px] leading-relaxed text-muted-foreground">
              会話から自動抽出された記憶は「記憶」画面で確認・編集できます。
              プロフィールは手動管理のため、AIによる自動更新は行いません。
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

function TagField({
  label,
  hint,
  values,
  onChange,
  placeholder,
}: {
  label: string;
  hint?: string;
  values: string[];
  onChange: (values: string[]) => void;
  placeholder?: string;
}) {
  const [draft, setDraft] = useState("");

  const add = () => {
    const value = draft.trim();
    if (!value) return;
    if (!values.includes(value)) onChange([...values, value]);
    setDraft("");
  };

  const remove = (value: string) => onChange(values.filter((v) => v !== value));

  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between">
        <Label>{label}</Label>
        {hint && <span className="text-[10px] text-muted-foreground">{hint}</span>}
      </div>

      <div className="flex flex-wrap gap-1.5 rounded-md border bg-transparent p-2">
        {values.map((value) => (
          <Badge key={value} variant="secondary" className="gap-1 py-1 text-xs font-normal">
            {value}
            <button
              type="button"
              onClick={() => remove(value)}
              className="rounded-full opacity-60 hover:opacity-100"
              aria-label={`${value} を削除`}
            >
              <X className="h-3 w-3" />
            </button>
          </Badge>
        ))}
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              add();
            }
            if (e.key === "Backspace" && !draft && values.length > 0) {
              onChange(values.slice(0, -1));
            }
          }}
          onBlur={add}
          placeholder={values.length === 0 ? placeholder : ""}
          className="min-w-[110px] flex-1 bg-transparent px-1 text-sm outline-none placeholder:text-muted-foreground"
        />
      </div>
    </div>
  );
}
