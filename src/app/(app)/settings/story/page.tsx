"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ImageIcon, RotateCcw, Save } from "lucide-react";
import { toast } from "sonner";

import { StoryStage } from "@/components/chat/story-stage";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useStorySettings } from "@/hooks/use-story-settings";
import { DEFAULT_CHARACTER_NAME, DEFAULT_SCENARIO_NAME } from "@/lib/story/defaults";
import { formatDateTime } from "@/lib/utils";

export default function StorySettingsPage() {
  const { settings, loading, saving, save } = useStorySettings();

  const [scenarioName, setScenarioName] = useState("");
  const [characterName, setCharacterName] = useState("");
  const [backgroundImageUrl, setBackgroundImageUrl] = useState("");
  const [characterImageUrl, setCharacterImageUrl] = useState("");
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    if (!settings) return;
    setScenarioName(settings.scenarioName);
    setCharacterName(settings.characterName);
    setBackgroundImageUrl(settings.backgroundImageUrl);
    setCharacterImageUrl(settings.characterImageUrl);
    setDirty(false);
  }, [settings]);

  const mark = <T,>(setter: (value: T) => void) => (value: T) => {
    setter(value);
    setDirty(true);
  };

  const handleSave = async () => {
    try {
      await save({ scenarioName, characterName, backgroundImageUrl, characterImageUrl });
      toast.success("ストーリー設定を保存しました");
      setDirty(false);
    } catch (error) {
      console.error(error);
      toast.error("保存に失敗しました");
    }
  };

  const resetDefaults = () => {
    setScenarioName(DEFAULT_SCENARIO_NAME);
    setCharacterName(DEFAULT_CHARACTER_NAME);
    setBackgroundImageUrl("");
    setCharacterImageUrl("");
    setDirty(true);
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="flex h-14 shrink-0 items-center gap-2 border-b px-3 md:px-6">
        <Button asChild variant="ghost" size="icon" className="h-9 w-9" aria-label="戻る">
          <Link href="/chat">
            <ArrowLeft className="h-4 w-4" />
          </Link>
        </Button>
        <div className="min-w-0 flex-1">
          <h1 className="text-sm font-medium">ストーリー設定</h1>
          <p className="truncate text-[11px] text-muted-foreground">
            背景・キャラクター・シナリオ名はすべての会話に反映されます
          </p>
        </div>
        {settings?.updatedAt && (
          <span className="hidden text-[11px] text-muted-foreground sm:block">
            {formatDateTime(settings.updatedAt)}
          </span>
        )}
      </header>

      <div className="scrollbar-thin min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <div className="mx-auto w-full max-w-2xl space-y-5 px-4 py-5 md:px-6">
          {/* プレビュー */}
          <section>
            <p className="mb-2 text-[11px] text-muted-foreground">プレビュー</p>
            <StoryStage
              compact
              backgroundImageUrl={backgroundImageUrl.trim()}
              characterImageUrl={characterImageUrl.trim()}
              scenarioName={scenarioName}
              characterName={characterName}
            />
          </section>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">シナリオ</CardTitle>
              <CardDescription>チャット上部に表示される名前です。</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="scenarioName">シナリオ名</Label>
                <Input
                  id="scenarioName"
                  value={scenarioName}
                  onChange={(e) => mark(setScenarioName)(e.target.value)}
                  placeholder="例: 魔法学園"
                  maxLength={80}
                  disabled={loading}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="characterName">キャラクター名</Label>
                <Input
                  id="characterName"
                  value={characterName}
                  onChange={(e) => mark(setCharacterName)(e.target.value)}
                  placeholder="例: ミナ"
                  maxLength={40}
                  disabled={loading}
                />
                <p className="text-[10px] text-muted-foreground">
                  応答の話者名として使われます (【{characterName || DEFAULT_CHARACTER_NAME}】形式)
                </p>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">画像</CardTitle>
              <CardDescription>
                未設定の場合は「No Background」「No Character」のプレースホルダーが表示されます。
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="backgroundImageUrl">背景画像URL</Label>
                <div className="relative">
                  <ImageIcon className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="backgroundImageUrl"
                    value={backgroundImageUrl}
                    onChange={(e) => mark(setBackgroundImageUrl)(e.target.value)}
                    placeholder="https://example.com/background.jpg"
                    inputMode="url"
                    className="pl-9"
                    disabled={loading}
                  />
                </div>
                <p className="text-[10px] text-muted-foreground">
                  https の画像URL、または /images/... のサイト内パス
                </p>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="characterImageUrl">キャラクター画像URL</Label>
                <div className="relative">
                  <ImageIcon className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="characterImageUrl"
                    value={characterImageUrl}
                    onChange={(e) => mark(setCharacterImageUrl)(e.target.value)}
                    placeholder="https://example.com/character.png"
                    inputMode="url"
                    className="pl-9"
                    disabled={loading}
                  />
                </div>
                <p className="text-[10px] text-muted-foreground">
                  背景透過のPNG推奨。下端を基準に配置されます
                </p>
              </div>
            </CardContent>
          </Card>

          <div className="flex items-center justify-between gap-2 pb-[calc(env(safe-area-inset-bottom)+8px)]">
            <Button variant="ghost" onClick={resetDefaults} disabled={saving}>
              <RotateCcw className="h-3.5 w-3.5" />
              初期値に戻す
            </Button>
            <Button onClick={() => void handleSave()} disabled={saving || loading || !dirty}>
              <Save className="h-3.5 w-3.5" />
              {saving ? "保存中..." : "保存する"}
            </Button>
          </div>

          <p className="text-[11px] leading-relaxed text-muted-foreground">
            設定は Firestore の <code className="rounded bg-muted px-1">storySettings</code>{" "}
            に保存されます。チャット履歴・長期記憶・プロフィールには影響しません。
          </p>
        </div>
      </div>
    </div>
  );
}
