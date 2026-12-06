import type { FireTimestamp } from "@/lib/utils";

/* -------------------------------------------------------------------------- */
/*  列挙値                                                                     */
/* -------------------------------------------------------------------------- */

export const MEMORY_CATEGORIES = [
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
] as const;

export type MemoryCategory = (typeof MEMORY_CATEGORIES)[number];

export const MEMORY_CATEGORY_LABELS: Record<MemoryCategory, string> = {
  profile: "プロフィール",
  project: "プロジェクト",
  agriculture: "農業",
  work: "仕事",
  health: "健康",
  family: "家族",
  goal: "目標",
  education: "学び",
  travel: "旅行",
  other: "その他",
};

export const MEMORY_CATEGORY_STYLES: Record<MemoryCategory, string> = {
  profile: "bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300",
  project: "bg-violet-100 text-violet-800 dark:bg-violet-950 dark:text-violet-300",
  agriculture: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300",
  work: "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-300",
  health: "bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300",
  family: "bg-pink-100 text-pink-800 dark:bg-pink-950 dark:text-pink-300",
  goal: "bg-indigo-100 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-300",
  education: "bg-cyan-100 text-cyan-800 dark:bg-cyan-950 dark:text-cyan-300",
  travel: "bg-teal-100 text-teal-800 dark:bg-teal-950 dark:text-teal-300",
  other: "bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300",
};

export type MessageRole = "user" | "assistant" | "system";

/* -------------------------------------------------------------------------- */
/*  ドキュメント型                                                             */
/* -------------------------------------------------------------------------- */

/** users/{uid} */
export interface UserDoc {
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
  createdAt: FireTimestamp | null;
  lastActiveAt: FireTimestamp | null;
}

/** profiles/{uid} — 検索対象外。毎回プロンプトに投入する */
export interface Profile {
  userId: string;
  residence: string;
  occupation: string;
  hobbies: string[];
  projects: string[];
  interests: string[];
  updatedAt: FireTimestamp | null;
}

/** longTermMemories/{id} */
export interface LongTermMemory {
  id: string;
  userId: string;
  fact: string;
  category: MemoryCategory;
  /** 0-100。MEMORY_MIN_IMPORTANCE 以上のみ保存される */
  importance: number;
  /** プロンプトに採用された回数 */
  useCount: number;
  /** 表記ゆれ吸収のための検索キーワード (正規化済み) */
  keywords: string[];
  sourceMessageId: string | null;
  conversationId: string | null;
  createdAt: FireTimestamp | null;
  lastUsedAt: FireTimestamp | null;
  active: boolean;
}

/** events/{id} */
export interface MemoryEvent {
  id: string;
  userId: string;
  title: string;
  description: string;
  /** YYYY-MM-DD (不明なら null) */
  date: string | null;
  category: MemoryCategory;
  importance: number;
  sourceMessageId: string | null;
  conversationId: string | null;
  createdAt: FireTimestamp | null;
}

/** conversations/{id} */
export interface Conversation {
  id: string;
  userId: string;
  title: string;
  messageCount: number;
  /** 要約済みのメッセージ数 (この値を基準に次の要約を判定) */
  summarizedUpTo: number;
  lastMessageAt: FireTimestamp | null;
  createdAt: FireTimestamp | null;
  /** ストーリーチャットUIで表示するか (未設定 = true) */
  storyMode?: boolean;
}

/** messages/{id} */
export interface Message {
  id: string;
  userId: string;
  conversationId: string;
  role: MessageRole;
  content: string;
  /** この応答生成で参照した長期記憶の id */
  usedMemoryIds: string[];
  /** この発言から抽出・保存された記憶の id */
  extractedMemoryIds: string[];
  /** Story Mode: 話者 (キャラクター名)。v1.0 のメッセージには存在しない */
  characterName?: string;
  /** Story Mode: 情景描写 (最初の地の文) */
  sceneDescription?: string;
  /** このメッセージを生成した時点でストーリーモードだったか */
  storyMode?: boolean;
  createdAt: FireTimestamp | null;
}

/** sessionSummaries/{id} */
export interface SessionSummary {
  id: string;
  userId: string;
  conversationId: string;
  summary: string;
  keyTopics: string[];
  /** 要約生成時点で新規保存された記憶の fact 一覧 */
  generatedMemories: string[];
  fromMessageCount: number;
  toMessageCount: number;
  createdAt: FireTimestamp | null;
}

/**
 * storySettings/{userId}
 * ユーザーごとに1件。v1.1 で追加 (既存コレクションへの影響なし)
 */
export interface StorySettings {
  userId: string;
  scenarioName: string;
  characterName: string;
  backgroundImageUrl: string;
  characterImageUrl: string;
  updatedAt: FireTimestamp | null;
}

/** ストーリー本文の構成要素 */
export type StorySegmentType = "narration" | "dialogue";

export interface StorySegment {
  type: StorySegmentType;
  /** narration は地の文、dialogue は「」を含むセリフ */
  text: string;
}

export interface ParsedStory {
  characterName: string | null;
  /** 最初の地の文 (情景描写) */
  sceneDescription: string | null;
  segments: StorySegment[];
}

/* -------------------------------------------------------------------------- */
/*  API 型                                                                     */
/* -------------------------------------------------------------------------- */

export interface ChatRequestBody {
  conversationId: string;
  messageId: string;
}

export interface ExtractedMemory {
  fact: string;
  category: MemoryCategory;
  importance: number;
  keywords: string[];
}

export interface ExtractedEvent {
  title: string;
  description: string;
  date: string | null;
  category: MemoryCategory;
  importance: number;
}

export interface ExtractionResult {
  memories: ExtractedMemory[];
  events: ExtractedEvent[];
}

export interface MemoryStats {
  profileFields: number;
  memories: number;
  activeMemories: number;
  events: number;
  summaries: number;
}
