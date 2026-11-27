import { generateJson, KEYWORD_SCHEMA, UTILITY_MODEL } from "@/lib/gemini/client";

const STOP_WORDS = new Set([
  "これ",
  "それ",
  "あれ",
  "ここ",
  "そこ",
  "どこ",
  "今日",
  "昨日",
  "明日",
  "自分",
  "私",
  "僕",
  "俺",
  "あなた",
  "です",
  "ます",
  "ください",
  "こと",
  "もの",
  "ため",
  "よう",
  "そう",
  "どう",
  "なに",
  "何",
  "which",
  "what",
  "that",
  "this",
  "the",
  "and",
  "for",
  "with",
  "about",
]);

/** 表記ゆれを吸収するための正規化 (保存側と検索側で必ず同じ関数を使う) */
export function normalizeKeyword(input: string): string {
  return input
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\s\u3000]+/g, "")
    .replace(/[、。,.!?！？「」『』（）()\[\]【】:：;；・\-ー~〜"']/g, "")
    .trim();
}

export function normalizeKeywords(list: string[] | undefined | null): string[] {
  if (!list) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of list) {
    if (typeof raw !== "string") continue;
    const kw = normalizeKeyword(raw);
    if (kw.length < 2 || kw.length > 32) continue;
    if (STOP_WORDS.has(kw)) continue;
    if (seen.has(kw)) continue;
    seen.add(kw);
    out.push(kw);
    if (out.length >= 10) break;
  }
  return out;
}

/**
 * ローカルフォールバック: Gemini が使えない場合でも検索を止めない。
 * 漢字/カタカナ/英数字の連続を名詞候補として抽出する。
 */
export function extractKeywordsLocally(text: string, limit = 8): string[] {
  const normalized = text.normalize("NFKC");
  const matches =
    normalized.match(/[\u4E00-\u9FFF]{2,}|[\u30A0-\u30FF]{2,}|[A-Za-z][A-Za-z0-9+.#-]{1,}/g) ?? [];

  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of matches) {
    const kw = normalizeKeyword(raw);
    if (kw.length < 2 || STOP_WORDS.has(kw)) continue;
    if (seen.has(kw)) continue;
    seen.add(kw);
    out.push(kw);
    if (out.length >= limit) break;
  }
  return out;
}

const KEYWORD_SYSTEM_PROMPT = `あなたは日本語テキストの検索キーワード抽出器です。
ユーザーの最新発言から、保存済みの長期記憶を検索するためのキーワードを抽出してください。

ルール:
- 名詞・固有名詞・専門用語を優先する (地名、作物名、人物、組織、製品、技術名、趣味)
- 助詞・助動詞・指示語・一般動詞は除外する
- 最大8件、各2〜16文字程度
- 表記ゆれ対策として、同じ概念の別表記を必要に応じて併記する (例: 「イチゴ」「いちご」)
- 発言に含まれない単語を推測で追加しない
- 該当がなければ空配列を返す`;

/**
 * 1. キーワード抽出
 * Gemini (軽量モデル) で抽出し、失敗時はローカル抽出にフォールバックする。
 */
export async function extractSearchKeywords(text: string): Promise<string[]> {
  const trimmed = text.trim();
  if (!trimmed) return [];

  try {
    const result = await generateJson<{ keywords: string[] }>({
      model: UTILITY_MODEL,
      systemInstruction: KEYWORD_SYSTEM_PROMPT,
      prompt: `# ユーザーの最新発言\n${trimmed}\n\n# 出力\nJSON のみ`,
      schema: KEYWORD_SCHEMA,
      temperature: 0.1,
      maxOutputTokens: 256,
    });
    const keywords = normalizeKeywords(result.keywords ?? []);
    if (keywords.length > 0) return keywords;
  } catch (error) {
    console.warn("[memory] keyword extraction failed, falling back to local", error);
  }

  return extractKeywordsLocally(trimmed);
}
