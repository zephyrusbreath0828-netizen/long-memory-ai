"use client";

import { useCallback, useEffect, useState } from "react";
import { doc, onSnapshot, serverTimestamp, setDoc } from "firebase/firestore";

import { useAuth } from "@/hooks/use-auth";
import { getDb } from "@/lib/firebase/client";
import {
  emptyStorySettings,
  normalizeStorySettings,
  sanitizeImageUrl,
} from "@/lib/story/defaults";
import type { StorySettings } from "@/lib/types";

export interface StorySettingsInput {
  scenarioName: string;
  characterName: string;
  backgroundImageUrl: string;
  characterImageUrl: string;
}

/**
 * storySettings/{userId} の購読と保存。
 * 未作成の場合は初期値を返し、保存時に初めてドキュメントを作る。
 */
export function useStorySettings() {
  const { user } = useAuth();
  const [settings, setSettings] = useState<StorySettings>(() => emptyStorySettings());
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!user) {
      setSettings(emptyStorySettings());
      setLoading(false);
      return;
    }

    setLoading(true);
    const unsubscribe = onSnapshot(
      doc(getDb(), "storySettings", user.uid),
      (snapshot) => {
        setSettings(normalizeStorySettings(user.uid, snapshot.data()));
        setLoading(false);
      },
      (error) => {
        console.error("[ story] settings snapshot failed", error);
        setSettings(emptyStorySettings(user.uid));
        setLoading(false);
      },
    );

    return () => unsubscribe();
  }, [user]);

  const save = useCallback(
    async (input: StorySettingsInput) => {
      if (!user) throw new Error("ログインが必要です。");
      setSaving(true);
      try {
        await setDoc(
          doc(getDb(), "storySettings", user.uid),
          {
            userId: user.uid,
            scenarioName: input.scenarioName.trim().slice(0, 80),
            characterName: input.characterName.trim().slice(0, 40),
            backgroundImageUrl: sanitizeImageUrl(input.backgroundImageUrl),
            characterImageUrl: sanitizeImageUrl(input.characterImageUrl),
            updatedAt: serverTimestamp(),
          },
          { merge: true },
        );
      } finally {
        setSaving(false);
      }
    },
    [user],
  );

  return { settings, loading, saving, save };
}
