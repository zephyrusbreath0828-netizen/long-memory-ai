import type { StorySettings } from "@/lib/types";

export const DEFAULT_SCENARIO_NAME = "はじまりの物語";
export const DEFAULT_CHARACTER_NAME = "ミナ";

/**
 * 未設定ユーザー向けの初期値。
 * 画像URLは空文字 = プレースホルダー表示 (No Background / No Character)。
 */
export function emptyStorySettings(userId = ""): StorySettings {
  return {
    userId,
    scenarioName: DEFAULT_SCENARIO_NAME,
    characterName: DEFAULT_CHARACTER_NAME,
    backgroundImageUrl: "",
    characterImageUrl: "",
    updatedAt: null,
  };
}

/** Firestore から読んだ生データを安全に正規化する */
export function normalizeStorySettings(
  userId: string,
  data: Record<string, unknown> | undefined | null,
): StorySettings {
  const base = emptyStorySettings(userId);
  if (!data) return base;
  const str = (key: string, fallback: string) => {
    const value = data[key];
    return typeof value === "string" ? value : fallback;
  };
  return {
    userId,
    scenarioName: str("scenarioName", base.scenarioName).slice(0, 80),
    characterName: str("characterName", base.characterName).slice(0, 40),
    backgroundImageUrl: str("backgroundImageUrl", ""),
    characterImageUrl: str("characterImageUrl", ""),
    updatedAt: (data.updatedAt as StorySettings["updatedAt"]) ?? null,
  };
}

/** http(s) もしくはルート相対のURLのみ許可 (javascript: 等の混入防止) */
export function sanitizeImageUrl(input: string): string {
  const value = input.trim();
  if (!value) return "";
  if (value.startsWith("/")) return value;
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : "";
  } catch {
    return "";
  }
}
