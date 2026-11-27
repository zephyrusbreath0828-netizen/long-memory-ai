import { cert, getApps, initializeApp, type App } from "firebase-admin/app";
import { getAuth, type Auth } from "firebase-admin/auth";
import { getFirestore, type Firestore } from "firebase-admin/firestore";

let appSingleton: App | null = null;
let dbSingleton: Firestore | null = null;
let authSingleton: Auth | null = null;

function normalizePrivateKey(key: string | undefined): string | undefined {
  if (!key) return undefined;
  // Vercel 等では改行が \n のまま入るため復元する
  const withNewlines = key.includes("\\n") ? key.replace(/\\n/g, "\n") : key;
  return withNewlines.replace(/^"|"$/g, "");
}

export function isAdminConfigured(): boolean {
  return Boolean(
    process.env.FIREBASE_ADMIN_PROJECT_ID &&
      process.env.FIREBASE_ADMIN_CLIENT_EMAIL &&
      process.env.FIREBASE_ADMIN_PRIVATE_KEY,
  );
}

function getAdminApp(): App {
  if (appSingleton) return appSingleton;
  if (getApps().length > 0) {
    appSingleton = getApps()[0];
    return appSingleton;
  }

  const projectId = process.env.FIREBASE_ADMIN_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_ADMIN_CLIENT_EMAIL;
  const privateKey = normalizePrivateKey(process.env.FIREBASE_ADMIN_PRIVATE_KEY);

  if (!projectId || !clientEmail || !privateKey) {
    throw new Error(
      "Firebase Admin SDK の認証情報が未設定です (FIREBASE_ADMIN_PROJECT_ID / CLIENT_EMAIL / PRIVATE_KEY)。",
    );
  }

  appSingleton = initializeApp({
    credential: cert({ projectId, clientEmail, privateKey }),
    projectId,
  });
  return appSingleton;
}

export function adminDb(): Firestore {
  if (dbSingleton) return dbSingleton;
  const db = getFirestore(getAdminApp());
  try {
    db.settings({ ignoreUndefinedProperties: true });
  } catch {
    /* 既に設定済みの場合は無視 */
  }
  dbSingleton = db;
  return db;
}

export function adminAuth(): Auth {
  if (authSingleton) return authSingleton;
  authSingleton = getAuth(getAdminApp());
  return authSingleton;
}
