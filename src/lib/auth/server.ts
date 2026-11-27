import { adminAuth, isAdminConfigured } from "@/lib/firebase/admin";

export class ApiError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export interface AuthedUser {
  uid: string;
  email: string | null;
  name: string | null;
  picture: string | null;
}

/**
 * Authorization: Bearer <Firebase ID Token> を検証する。
 * 全 API ルートはこの関数を通してユーザーを確定させる。
 */
export async function requireUser(req: Request): Promise<AuthedUser> {
  if (!isAdminConfigured()) {
    throw new ApiError(
      500,
      "server_misconfigured",
      "サーバの Firebase Admin 認証情報が未設定です。",
    );
  }

  const header = req.headers.get("authorization") ?? "";
  if (!header.startsWith("Bearer ")) {
    throw new ApiError(401, "unauthenticated", "認証トークンがありません。");
  }

  const token = header.slice("Bearer ".length).trim();
  if (!token) {
    throw new ApiError(401, "unauthenticated", "認証トークンが空です。");
  }

  try {
    const decoded = await adminAuth().verifyIdToken(token, true);
    return {
      uid: decoded.uid,
      email: decoded.email ?? null,
      name: (decoded.name as string | undefined) ?? null,
      picture: (decoded.picture as string | undefined) ?? null,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "unknown";
    throw new ApiError(401, "invalid_token", `認証トークンの検証に失敗しました: ${message}`);
  }
}

export function apiErrorResponse(error: unknown): Response {
  if (error instanceof ApiError) {
    return Response.json(
      { error: error.code, message: error.message },
      { status: error.status },
    );
  }
  console.error("[api] unexpected error", error);
  const message = error instanceof Error ? error.message : "予期しないエラーが発生しました。";
  return Response.json({ error: "internal_error", message }, { status: 500 });
}
