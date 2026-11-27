"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut as firebaseSignOut,
  type User,
} from "firebase/auth";

import { getFirebaseAuth, getGoogleProvider } from "@/lib/firebase/client";
import { ensureUserDocuments } from "@/lib/firebase/user-docs";

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  error: string | null;
  signInWithGoogle: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let unsubscribe: (() => void) | undefined;
    try {
      const auth = getFirebaseAuth();
      unsubscribe = onAuthStateChanged(
        auth,
        (nextUser) => {
          setUser(nextUser);
          setLoading(false);
          if (nextUser) {
            ensureUserDocuments(nextUser).catch((e) => {
              console.warn("[auth] failed to ensure user documents", e);
            });
          }
        },
        (e) => {
          console.error("[auth] state error", e);
          setError(e.message);
          setLoading(false);
        },
      );
    } catch (e) {
      // env 未設定など
      console.error("[auth] initialization failed", e);
      setError(e instanceof Error ? e.message : "Firebase の初期化に失敗しました。");
      setLoading(false);
    }
    return () => unsubscribe?.();
  }, []);

  const signInWithGoogle = useCallback(async () => {
    setError(null);
    try {
      const auth = getFirebaseAuth();
      await signInWithPopup(auth, getGoogleProvider());
    } catch (e) {
      const message = e instanceof Error ? e.message : "ログインに失敗しました。";
      if (!message.includes("popup-closed-by-user")) {
        setError(message);
      }
      throw e;
    }
  }, []);

  const signOut = useCallback(async () => {
    await firebaseSignOut(getFirebaseAuth());
  }, []);

  const value = useMemo(
    () => ({ user, loading, error, signInWithGoogle, signOut }),
    [user, loading, error, signInWithGoogle, signOut],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used within <AuthProvider>");
  return context;
}
