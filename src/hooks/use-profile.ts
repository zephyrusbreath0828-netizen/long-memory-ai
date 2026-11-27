"use client";

import { useEffect, useState } from "react";
import { doc, onSnapshot, serverTimestamp, setDoc } from "firebase/firestore";

import { useAuth } from "@/hooks/use-auth";
import { getDb } from "@/lib/firebase/client";
import type { Profile } from "@/lib/types";

const EMPTY_PROFILE = (userId: string): Profile => ({
  userId,
  residence: "",
  occupation: "",
  hobbies: [],
  projects: [],
  interests: [],
  updatedAt: null,
});

export function useProfile() {
  const { user } = useAuth();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) {
      setProfile(null);
      setLoading(false);
      return;
    }
    const db = getDb();
    const unsubscribe = onSnapshot(
      doc(db, "profiles", user.uid),
      (snapshot) => {
        if (!snapshot.exists()) {
          setProfile(EMPTY_PROFILE(user.uid));
        } else {
          const data = snapshot.data();
          setProfile({
            userId: user.uid,
            residence: String(data.residence ?? ""),
            occupation: String(data.occupation ?? ""),
            hobbies: Array.isArray(data.hobbies) ? data.hobbies : [],
            projects: Array.isArray(data.projects) ? data.projects : [],
            interests: Array.isArray(data.interests) ? data.interests : [],
            updatedAt: data.updatedAt ?? null,
          });
        }
        setLoading(false);
      },
      (e) => {
        console.error("[profile] snapshot error", e);
        setLoading(false);
      },
    );
    return () => unsubscribe();
  }, [user]);

  const saveProfile = async (patch: Omit<Profile, "userId" | "updatedAt">) => {
    if (!user) throw new Error("ログインが必要です。");
    const db = getDb();
    await setDoc(
      doc(db, "profiles", user.uid),
      {
        userId: user.uid,
        residence: patch.residence.trim(),
        occupation: patch.occupation.trim(),
        hobbies: patch.hobbies,
        projects: patch.projects,
        interests: patch.interests,
        updatedAt: serverTimestamp(),
      },
      { merge: true },
    );
  };

  return { profile, loading, saveProfile };
}

/** プロフィールのうち、値が入っている項目数 (メモリーサイドバー表示用) */
export function countProfileFields(profile: Profile | null): number {
  if (!profile) return 0;
  let count = 0;
  if (profile.residence.trim()) count += 1;
  if (profile.occupation.trim()) count += 1;
  if (profile.hobbies.length > 0) count += 1;
  if (profile.projects.length > 0) count += 1;
  if (profile.interests.length > 0) count += 1;
  return count;
}
