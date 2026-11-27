import Link from "next/link";
import { ArrowRight, Brain, Lock, Sparkles } from "lucide-react";

import { Button } from "@/components/ui/button";

export default function LandingPage() {
  return (
    <main className="relative flex min-h-screen flex-col overflow-hidden">
      {/* 背景のグラデーション */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(60%_50%_at_50%_0%,hsl(38_40%_92%)_0%,transparent_70%)] dark:bg-[radial-gradient(60%_50%_at_50%_0%,hsl(30_20%_18%)_0%,transparent_70%)]"
      />

      <header className="mx-auto flex w-full max-w-6xl items-center justify-between px-6 py-6">
        <div className="flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <Brain className="h-4 w-4" />
          </span>
          <span className="text-lg font-semibold tracking-tight">Memoria</span>
        </div>
        <Button asChild variant="ghost" size="sm">
          <Link href="/login">ログイン</Link>
        </Button>
      </header>

      <section className="mx-auto flex w-full max-w-3xl flex-1 flex-col items-start justify-center px-6 pb-24 pt-10">
        <span className="mb-6 inline-flex items-center gap-2 rounded-full border bg-background/60 px-3 py-1 text-xs text-muted-foreground backdrop-blur">
          <Sparkles className="h-3.5 w-3.5" />
          長期記憶型パーソナルAI
        </span>

        <h1 className="text-balance text-4xl font-semibold leading-tight tracking-tight sm:text-5xl">
          話したことを、
          <br className="sm:hidden" />
          忘れないAI。
        </h1>

        <p className="mt-6 max-w-xl text-balance text-base leading-relaxed text-muted-foreground">
          会話のたびに、あなたの暮らし・仕事・プロジェクトに関する重要な情報を抽出し、
          長期記憶として蓄積します。次に話すとき、AIはその文脈から始めます。
        </p>

        <div className="mt-10 flex flex-wrap items-center gap-3">
          <Button asChild size="lg">
            <Link href="/login">
              Googleで始める
              <ArrowRight className="h-4 w-4" />
            </Link>
          </Button>
          <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <Lock className="h-3.5 w-3.5" />
            データはあなたのアカウントにのみ保存されます
          </span>
        </div>

        <dl className="mt-16 grid w-full gap-4 sm:grid-cols-3">
          {[
            { term: "記憶の抽出", desc: "発言から永続的な事実だけを自動抽出" },
            { term: "記憶の検索", desc: "キーワード検索 + AI再ランキングでTop10" },
            { term: "記憶の編集", desc: "保存された記憶をいつでも修正・無効化" },
          ].map((item) => (
            <div key={item.term} className="rounded-xl border bg-card/60 p-5 backdrop-blur">
              <dt className="text-sm font-medium">{item.term}</dt>
              <dd className="mt-1.5 text-xs leading-relaxed text-muted-foreground">{item.desc}</dd>
            </div>
          ))}
        </dl>
      </section>

      <footer className="mx-auto flex w-full max-w-6xl items-center justify-between px-6 py-6 text-xs text-muted-foreground">
        <span>Memoria — Next.js 15 / Firebase / Gemini</span>
        <span className="tabular-nums">Version v1.0.0</span>
      </footer>
    </main>
  );
}
