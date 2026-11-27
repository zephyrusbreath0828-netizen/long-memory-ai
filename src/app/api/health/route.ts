import { NextResponse } from "next/server";

import { isAdminConfigured } from "@/lib/firebase/admin";

export const runtime = "nodejs";

/**
 * GET /api/health
 * デプロイ後に「環境変数が揃っているか」を確認するためのヘルスチェック。
 * 秘密情報そのものは返さない。
 */
export async function GET() {
  const checks = {
    firebaseClient: Boolean(
      process.env.NEXT_PUBLIC_FIREBASE_API_KEY && process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
    ),
    firebaseAdmin: isAdminConfigured(),
    gemini: Boolean(process.env.GEMINI_API_KEY),
  };

  const ok = Object.values(checks).every(Boolean);

  return NextResponse.json(
    {
      ok,
      checks,
      models: {
        chat: process.env.GEMINI_CHAT_MODEL ?? "gemini-2.5-flash",
        utility: process.env.GEMINI_UTILITY_MODEL ?? "gemini-2.5-flash-lite",
      },
      timestamp: new Date().toISOString(),
    },
    { status: ok ? 200 : 503 },
  );
}
