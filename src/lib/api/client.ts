"use client";

import { getFirebaseAuth } from "@/lib/firebase/client";

/**
 * Firebase ID Token を付与して API を呼ぶためのラッパー。
 * トークンは SDK が自動更新するため、毎回 getIdToken() で取得する。
 */
export async function authFetch(input: string, init: RequestInit = {}): Promise<Response> {
  const user = getFirebaseAuth().currentUser;
  if (!user) {
    throw new Error("ログインが必要です。");
  }
  const token = await user.getIdToken();
  const headers = new Headers(init.headers);
  headers.set("Authorization", `Bearer ${token}`);
  if (init.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  return fetch(input, { ...init, headers });
}

export async function parseApiError(res: Response): Promise<string> {
  try {
    const data = (await res.clone().json()) as { message?: string; error?: string };
    return data.message ?? data.error ?? `リクエストに失敗しました (${res.status})`;
  } catch {
    return `リクエストに失敗しました (${res.status})`;
  }
}
