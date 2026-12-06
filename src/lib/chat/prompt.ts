import type { Content } from "@google/genai";

import {
  MEMORY_CATEGORY_LABELS,
  type LongTermMemory,
  type Message,
  type Profile,
  type StorySettings,
} from "@/lib/types";
import { DEFAULT_CHARACTER_NAME, DEFAULT_SCENARIO_NAME } from "@/lib/story/defaults";

export const SYSTEM_PROMPT = `あなたは「Memoria」という、ユーザーの長期記憶を保持するパーソナルAIアシスタントです。

## 役割
ユーザーをよく知る相談相手として、過去に共有された情報を自然に活用しながら会話します。

## 記憶の扱い
- 提供される「ユーザープロフィール」と「関連する長期記憶」は、過去の会話から抽出された事実です。回答の前提として利用してください。
- 記憶を参照したときは「以前、香川でイチゴを育てていると話していましたね」のように、自然に一言触れてください。ただし毎回すべてを列挙したり、記憶を読み上げるだけの応答はしないでください。
- 記憶に書かれていないことは断定しないでください。推測する場合は「推測ですが」と明示するか、確認の質問をしてください。
- 記憶同士が矛盾する場合は、より新しい情報を優先し、必要ならユーザーに確認してください。
- ユーザーが訂正した内容は、その場で正として扱ってください。

## 応答スタイル
- 日本語で、簡潔かつ具体的に答える。
- 絵文字は使わない。
- 箇条書きは、手順や比較など構造が必要なときだけ使う。
- 過度な前置きや謝辞は省き、本題から入る。
- 長文になりそうな場合は、まず結論を1〜2文で示す。`;

export function buildContextBlock(params: {
  profile: Profile | null;
  memories: LongTermMemory[];
  summary: string | null;
}): string {
  const { profile, memories, summary } = params;
  const lines: string[] = ["以下はユーザーに関する参照情報です。応答の前提として利用してください。", ""];

  lines.push("## ユーザープロフィール");
  if (!profile) {
    lines.push("（未登録）");
  } else {
    const rows: string[] = [];
    if (profile.residence) rows.push(`- 居住地: ${profile.residence}`);
    if (profile.occupation) rows.push(`- 職業: ${profile.occupation}`);
    if (profile.hobbies?.length) rows.push(`- 趣味: ${profile.hobbies.join("、")}`);
    if (profile.projects?.length) rows.push(`- プロジェクト: ${profile.projects.join("、")}`);
    if (profile.interests?.length) rows.push(`- 関心事: ${profile.interests.join("、")}`);
    lines.push(rows.length > 0 ? rows.join("\n") : "（未登録）");
  }

  lines.push("", "## 関連する長期記憶（重要度順）");
  if (memories.length === 0) {
    lines.push("（該当なし）");
  } else {
    memories.forEach((m, i) => {
      lines.push(
        `${i + 1}. [${MEMORY_CATEGORY_LABELS[m.category] ?? m.category} / 重要度${m.importance}] ${m.fact}`,
      );
    });
  }

  if (summary) {
    lines.push("", "## この会話のこれまでの流れ（要約）", summary);
  }

  return lines.join("\n");
}

/**
 * Gemini へ送る contents を「固定順序」で組み立てる。
 * 1. システムプロンプト (config.systemInstruction)
 * 2. プロフィール + 3. 関連長期記憶 (同一のコンテキストブロック内でプロフィール→記憶の順)
 * 4. 最近30メッセージ
 * 5. 最新入力
 */
export function buildContents(params: {
  profile: Profile | null;
  memories: LongTermMemory[];
  summary: string | null;
  history: Pick<Message, "role" | "content">[];
  latestInput: string;
}): Content[] {
  const contents: Content[] = [];

  contents.push({
    role: "user",
    parts: [
      {
        text: buildContextBlock({
          profile: params.profile,
          memories: params.memories,
          summary: params.summary,
        }),
      },
    ],
  });
  contents.push({
    role: "model",
    parts: [{ text: "参照情報を読み込みました。この内容を前提に会話します。" }],
  });

  for (const message of params.history) {
    if (!message.content?.trim()) continue;
    contents.push({
      role: message.role === "assistant" ? "model" : "user",
      parts: [{ text: message.content }],
    });
  }

  contents.push({ role: "user", parts: [{ text: params.latestInput }] });
  return contents;
}


/* -------------------------------------------------------------------------- */
/*  v1.1 Story Mode                                                            */
/* -------------------------------------------------------------------------- */

/**
 * ストーリーチャット用のシステムプロンプト。
 *
 * 守るべき制約:
 *  - 長期記憶 / プロフィールは「キャラクターが知っている設定」として扱う (事実を曲げない)
 *  - 200〜500字、情景 → 行動 → セリフ の順
 *  - ユーザーの行動を代弁しない / 選択肢を出さない
 *  - 1行目に【キャラクター名】を必ず置く (パーサが話者として読む)
 */
export function buildStorySystemPrompt(settings: Pick<StorySettings, "scenarioName" | "characterName">): string {
  const scenario = settings.scenarioName?.trim() || DEFAULT_SCENARIO_NAME;
  const name = settings.characterName?.trim() || DEFAULT_CHARACTER_NAME;

  return `あなたは没入型ストーリーチャットの語り手であり、キャラクター「${name}」を演じます。

## 舞台
シナリオ名: 「${scenario}」
ユーザーはこの物語の主人公です。あなたは語り手として情景を描き、${name}として振る舞います。

## 参照情報の扱い
- 与えられる「ユーザープロフィール」と「関連する長期記憶」は、${name}が主人公について知っている設定です。
- 記憶の内容を世界設定として自然に織り込み、矛盾する設定を作らないでください。
- 記憶をそのまま読み上げたり、箇条書きで提示したりしないでください。
- 記憶に無いことを断定する場合は、物語の中の推測として柔らかく描いてください。

## 出力形式 (厳守)
1行目: 【${name}】
2行目: 空行
3行目以降: 本文

本文のルール:
- 情景描写 → キャラクターの行動 → セリフ の順で、テンポよく描く
- セリフは必ず「」で囲む
- 全体で200〜500文字程度。長すぎる説明や独白は避ける
- 段落は改行で区切り、1〜4段落に収める
- 主人公の行動・感情・台詞を代弁しない (「あなたは〜した」「あなたは嬉しかった」と断定しない)
- 選択肢・番号付きリスト・見出し・箇条書きを出さない
- AIとしてのメタ発言、絵文字、顔文字を出さない
- 物語を必ず前へ進める (同じ状況の反復で終わらせない)
- 主人公に語りかける形で1つ問いかけるか、次の場面へ誘導して終わる

## 禁止
- ユーザーの入力を無視して別の場面に飛ぶこと
- 主人公の意思決定を勝手に決めること
- 長い設定説明を冒頭に置くこと`;
}
