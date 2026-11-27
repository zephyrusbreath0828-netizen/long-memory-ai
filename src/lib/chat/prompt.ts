import type { Content } from "@google/genai";

import { MEMORY_CATEGORY_LABELS, type LongTermMemory, type Message, type Profile } from "@/lib/types";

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
