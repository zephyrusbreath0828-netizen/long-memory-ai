import type { ParsedStory, StorySegment } from "@/lib/types";

/**
 * ストーリー応答のパーサ。
 *
 * 期待する形式:
 *   【ミナ】
 *
 *   放課後の教室には夕陽が差し込んでいる。
 *
 *   ミナは窓際から振り返った。
 *   「今日は少し遅かったですね。」
 *
 * 先頭の話者行が無い場合や、モデルが形式を外した場合も壊れないように、
 * 「行単位で地の文とセリフ(「」)に分解する」という緩い規則で処理する。
 */

const SPEAKER_LINE = /^\s*[【\[]\s*([^】\]]{1,32})\s*[】\]]\s*$/;
const SPEAKER_PREFIX = /^\s*[【\[]\s*([^】\]]{1,32})\s*[】\]]\s*/;
const QUOTED = /(「[^」]*」|『[^』]*』)/g;

function splitLine(line: string): StorySegment[] {
  const segments: StorySegment[] = [];
  const parts = line.split(QUOTED);

  let narration = "";
  const flush = () => {
    const text = narration.trim();
    if (text) segments.push({ type: "narration", text });
    narration = "";
  };

  for (const part of parts) {
    if (!part) continue;
    const isQuote =
      (part.startsWith("「") && part.endsWith("」")) || (part.startsWith("『") && part.endsWith("』"));
    if (isQuote) {
      flush();
      segments.push({ type: "dialogue", text: part });
    } else {
      narration += part;
    }
  }
  flush();

  return segments;
}

export function parseStory(raw: string, fallbackCharacterName?: string): ParsedStory {
  const source = (raw ?? "").replace(/\r\n/g, "\n");

  let characterName: string | null = null;
  let body = source;

  // 先頭の「【名前】」を話者として取り出す (本文中に残っていても後段で除去)
  const prefix = SPEAKER_PREFIX.exec(body);
  if (prefix) {
    characterName = prefix[1].trim() || null;
    body = body.slice(prefix[0].length);
  }

  const segments: StorySegment[] = [];
  for (const rawLine of body.split("\n")) {
    const line = rawLine.trim();
    if (!line) continue;
    // 段落中に混ざった話者行は表示しない
    if (SPEAKER_LINE.test(line)) continue;
    segments.push(...splitLine(line));
  }

  const sceneDescription = segments.find((s) => s.type === "narration")?.text ?? null;

  return {
    characterName: characterName ?? (fallbackCharacterName?.trim() || null),
    sceneDescription,
    segments,
  };
}

/** ストリーミング途中でも安全に描画できるよう、末尾の未完了な「」を補完する */
export function closeDanglingQuote(text: string): string {
  const open = (text.match(/「/g) ?? []).length;
  const close = (text.match(/」/g) ?? []).length;
  if (open > close) return `${text}」`;
  return text;
}

/** 一覧・通知用にストーリー本文から1〜2文のプレビューを作る */
export function storyPreview(raw: string, max = 90): string {
  const { segments } = parseStory(raw);
  const joined = segments.map((s) => s.text).join(" ");
  const text = joined.replace(/[「」『』]/g, "").trim();
  return text.length > max ? `${text.slice(0, max)}…` : text;
}
