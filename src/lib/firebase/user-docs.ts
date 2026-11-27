"use client";

import type { User } from "firebase/auth";
import { doc, getDoc, serverTimestamp, setDoc } from "firebase/firestore";

import { getDb } from "@/lib/firebase/client";

/**
 * 初回ログイン時に users/{uid} と profiles/{uid} を作成する。
 * 既に存在する場合はログイン情報のみ更新する (プロフィールは上書きしない)。
 */
export async function ensureUserDocuments(user: User): Promise<void> {
  const db = getDb();

  const userRef = doc(db, "users", user.uid);
  const userSnap = await getDoc(userRef);

  if (!userSnap.exists()) {
    await setDoc(userRef, {
      uid: user.uid,
      email: user.email,
      displayName: user.displayName,
      photoURL: user.photoURL,
      createdAt: serverTimestamp(),
      lastActiveAt: serverTimestamp(),
    });
  } else {
    await setDoc(
      userRef,
      {
        email: user.email,
        displayName: user.displayName,
        photoURL: user.photoURL,
        lastActiveAt: serverTimestamp(),
      },
      { merge: true },
    );
  }

  const profileRef = doc(db, "profiles", user.uid);
  const profileSnap = await getDoc(profileRef);
  if (!profileSnap.exists()) {
    await setDoc(profileRef, {
      userId: user.uid,
      residence: "",
      occupation: "",
      hobbies: [],
      projects: [],
      interests: [],
      updatedAt: serverTimestamp(),
    });
  }
}
