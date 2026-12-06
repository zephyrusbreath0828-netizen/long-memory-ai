import { adminDb } from "@/lib/firebase/admin";
import { normalizeStorySettings } from "@/lib/story/defaults";
import type { StorySettings } from "@/lib/types";

/**
 * storySettings/{userId} を取得する。未作成なら初期値を返す (ドキュメントは作らない)。
 * サーバ専用 (Admin SDK)。
 */
export async function getStorySettings(userId: string): Promise<StorySettings> {
  try {
    const snap = await adminDb().collection("storySettings").doc(userId).get();
    return normalizeStorySettings(userId, snap.data());
  } catch (error) {
    console.warn("[story] failed to load settings, using defaults", error);
    return normalizeStorySettings(userId, null);
  }
}
