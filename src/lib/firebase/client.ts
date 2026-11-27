"use client";

import { getApp, getApps, initializeApp, type FirebaseApp } from "firebase/app";
import {
  browserLocalPersistence,
  getAuth,
  GoogleAuthProvider,
  setPersistence,
  type Auth,
} from "firebase/auth";
import { getFirestore, type Firestore } from "firebase/firestore";

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};

/**
 * Firebase はモジュール読み込み時ではなく「初回利用時」に初期化する。
 * (SSR / ビルド時に env が無くても落ちないようにするため)
 */
let appSingleton: FirebaseApp | null = null;
let authSingleton: Auth | null = null;
let dbSingleton: Firestore | null = null;
let persistenceReady: Promise<void> | null = null;

export function getFirebaseApp(): FirebaseApp {
  if (appSingleton) return appSingleton;
  if (getApps().length > 0) {
    appSingleton = getApp();
  } else {
    if (!firebaseConfig.apiKey || !firebaseConfig.projectId) {
      throw new Error(
        "Firebase の環境変数が未設定です。.env.local に NEXT_PUBLIC_FIREBASE_* を設定してください。",
      );
    }
    appSingleton = initializeApp(firebaseConfig);
  }
  return appSingleton;
}

export function getFirebaseAuth(): Auth {
  if (authSingleton) return authSingleton;
  authSingleton = getAuth(getFirebaseApp());
  if (typeof window !== "undefined" && !persistenceReady) {
    persistenceReady = setPersistence(authSingleton, browserLocalPersistence).catch(() => {
      /* 失敗しても既定の永続化で動作する */
    });
  }
  return authSingleton;
}

export function getDb(): Firestore {
  if (dbSingleton) return dbSingleton;
  dbSingleton = getFirestore(getFirebaseApp());
  return dbSingleton;
}

export function getGoogleProvider(): GoogleAuthProvider {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });
  return provider;
}
