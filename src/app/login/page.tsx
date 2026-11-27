"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Brain, Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/use-auth";

export default function LoginPage() {
  const { user, loading, signInWithGoogle, error } = useAuth();
  const router = useRouter();
  const [submitting, setSubmitting] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    if (!loading && user) {
      router.replace("/chat");
    }
  }, [loading, user, router]);

  const handleSignIn = async () => {
    setSubmitting(true);
    setLocalError(null);
    try {
      await signInWithGoogle();
      router.replace("/chat");
    } catch (e) {
      setLocalError(e instanceof Error ? e.message : "ログインに失敗しました。");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="flex min-h-screen items-center justify-center px-6">
      <div className="w-full max-w-sm">
        <Link href="/" className="mb-8 flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <Brain className="h-4 w-4" />
          </span>
          <span className="text-lg font-semibold tracking-tight">Memoria</span>
        </Link>

        <h1 className="text-2xl font-semibold tracking-tight">ログイン</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Googleアカウントでログインすると、あなた専用の記憶領域が作成されます。
        </p>

        <Button
          className="mt-8 w-full"
          size="lg"
          onClick={handleSignIn}
          disabled={submitting || loading}
        >
          {submitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              ログイン中...
            </>
          ) : (
            <>
              <GoogleIcon />
              Googleでログイン
            </>
          )}
        </Button>

        {(localError || error) && (
          <p className="mt-4 rounded-md border border-destructive/30 bg-destructive/5 p-3 text-xs text-destructive">
            {localError ?? error}
          </p>
        )}

        <p className="mt-6 text-center text-xs text-muted-foreground">
          続行することで、本サービスの利用規約に同意したものとみなされます。
        </p>
        <p className="mt-8 text-center text-[10px] tracking-wide text-muted-foreground">
          Version v1.0.0
        </p>
      </div>
    </main>
  );
}

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden>
      <path
        fill="currentColor"
        d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27 3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10 5.35 0 9.25-3.67 9.25-9.09 0-1.15-.15-1.81-.15-1.81Z"
      />
    </svg>
  );
}
