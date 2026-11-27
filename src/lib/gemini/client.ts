import { GoogleGenAI, Type } from "@google/genai";

let client: GoogleGenAI | null = null;

export function gemini(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY が未設定です。.env.local を確認してください。");
  }
  if (!client) {
    client = new GoogleGenAI({ apiKey });
  }
  return client;
}

export const CHAT_MODEL = process.env.GEMINI_CHAT_MODEL || "gemini-2.5-flash";
export const UTILITY_MODEL = process.env.GEMINI_UTILITY_MODEL || "gemini-2.5-flash-lite";

/** JSON 文字列からコードフェンス等を除去してパースする */
export function parseJsonLoose<T>(raw: string): T {
  let text = (raw ?? "").trim();
  if (!text) throw new Error("モデルの応答が空です。");
  // ```json ... ``` を除去
  text = text.replace(/^```(?:json)?\s*/i, "").replace(/```$/, "").trim();
  // 最初の { から最後の } までを抽出
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start >= 0 && end > start) {
    text = text.slice(start, end + 1);
  }
  return JSON.parse(text) as T;
}

export interface GenerateJsonOptions {
  model: string;
  systemInstruction: string;
  prompt: string;
  schema: Record<string, unknown>;
  temperature?: number;
  maxOutputTokens?: number;
}

/**
 * 構造化 JSON を生成する (記憶抽出 / キーワード生成 / 再ランキング用)。
 * 失敗時は呼び出し側でフォールバックする前提。
 */
export async function generateJson<T>(options: GenerateJsonOptions): Promise<T> {
  const response = await gemini().models.generateContent({
    model: options.model,
    contents: options.prompt,
    config: {
      systemInstruction: options.systemInstruction,
      responseMimeType: "application/json",
      // @google/genai の Schema 型に合わせるためキャスト
      responseSchema: options.schema as never,
      temperature: options.temperature ?? 0.2,
      maxOutputTokens: options.maxOutputTokens ?? 2048,
    },
  });

  return parseJsonLoose<T>(response.text ?? "");
}

/* -------------------------------------------------------------------------- */
/*  レスポンススキーマ                                                         */
/* -------------------------------------------------------------------------- */

const CATEGORY_ENUM = [
  "profile",
  "project",
  "agriculture",
  "work",
  "health",
  "family",
  "goal",
  "education",
  "travel",
  "other",
];

export const KEYWORD_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    keywords: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: "検索用キーワード (名詞・固有名詞中心、最大8件)",
    },
  },
  required: ["keywords"],
};

export const EXTRACTION_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    memories: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          fact: { type: Type.STRING, description: "三人称・現在形の短い事実文" },
          category: { type: Type.STRING, enum: CATEGORY_ENUM },
          importance: { type: Type.INTEGER, description: "0-100" },
          keywords: { type: Type.ARRAY, items: { type: Type.STRING } },
        },
        required: ["fact", "category", "importance", "keywords"],
      },
    },
    events: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          description: { type: Type.STRING },
          date: { type: Type.STRING, description: "YYYY-MM-DD。不明なら空文字" },
          category: { type: Type.STRING, enum: CATEGORY_ENUM },
          importance: { type: Type.INTEGER },
        },
        required: ["title", "description", "date", "category", "importance"],
      },
    },
  },
  required: ["memories", "events"],
};

export const RERANK_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    ranked: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          relevance: { type: Type.INTEGER, description: "0-100" },
        },
        required: ["id", "relevance"],
      },
    },
  },
  required: ["ranked"],
};

export const SUMMARY_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    summary: { type: Type.STRING },
    keyTopics: { type: Type.ARRAY, items: { type: Type.STRING } },
    generatedMemories: { type: Type.ARRAY, items: { type: Type.STRING } },
  },
  required: ["summary", "keyTopics", "generatedMemories"],
};
