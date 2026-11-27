# 開発者向け設計書 — Memoria v1

対象: v1（長期記憶に強いチャットアプリ）
最終更新: 2026-11

---

## 1. 目的と非目的

### 目的

1. 会話履歴の保存だけでなく、**重要情報を抽出・構造化して再利用する**長期記憶基盤を作る。
2. 無料枠の範囲で「忘れないAI」を成立させる（ベクトルDBなし）。
3. v2 以降のキャラクター / シナリオ / 画像 / LINE / 音声を載せられる拡張性を確保する。

### 非目的（v1 では実装しない）

- キャラクター・ペルソナ切替、好感度
- シナリオ（分岐・フラグ管理）
- 画像生成
- LINE / 音声などの外部チャネル
- マルチテナント（組織・共有）機能

---

## 2. システム構成

```
┌─────────────── Browser (Next.js Client Components) ───────────────┐
│  AuthProvider (Firebase Auth / Google)                             │
│  Firestore Client SDK                                              │
│    ├ conversations / messages  … リアルタイム購読                   │
│    ├ longTermMemories / profiles … 購読 + CRUD                      │
│    └ 集計は getCountFromServer                                     │
│  authFetch() … ID Token を Authorization に付与                     │
└──────────────────────────────┬─────────────────────────────────────┘
                               │ HTTPS
┌──────────────────────────────▼─────────────────────────────────────┐
│ Route Handlers (Node.js runtime)                                    │
│  /api/chat            … 文脈構築 → Gemini ストリーム → 応答保存      │
│  /api/memory/extract  … 抽出 → 重複排除 → 保存 → 要約判定           │
│  /api/health          … 環境変数チェック                            │
│  requireUser() … verifyIdToken(token, checkRevoked=true)            │
│  Admin SDK … Rules をバイパスして信頼できる書き込みを行う            │
└──────────────────────────────┬─────────────────────────────────────┘
                               │
                  ┌────────────▼─────────────┐
                  │ Gemini API (@google/genai) │
                  │  chat: gemini-2.5-flash    │
                  │  utility: 2.5-flash-lite   │
                  └────────────────────────────┘
```

### なぜ「クライアント書き込み + サーバ書き込み」の混在なのか

| 書き込み主体 | 対象 | 理由 |
| --- | --- | --- |
| クライアント | `messages`（user）、`conversations`、`profiles`、`longTermMemories`（編集・無効化・削除） | 体感速度。オプティミスティックUIとリアルタイム同期。Rules で本人性を強制できる |
| サーバ | `messages`（assistant）、`longTermMemories`（抽出）、`events`、`sessionSummaries` | Gemini キーとプロンプトを秘匿する必要がある。`messages.update` を禁止することで「AI応答の捏造」を防ぐ |

---

## 3. データモデル

### 3.1 共通方針

- **トップレベルコレクション + `userId` フィールド**。Rules は `resource.data.userId == request.auth.uid` を要求するため、**すべてのクエリに `where("userId","==",uid)` が必須**（Rules はフィルタではない）。
- 時刻は `serverTimestamp()`。クライアント時刻を混在させると並び順が壊れるため、書き込みはすべてサーバ時刻。
- 型は `src/lib/types.ts` に集約。`FireTimestamp` は client/admin 双方の Timestamp を構造的に受ける抽象型。

### 3.2 `profiles/{uid}`

```ts
{
  userId: string;
  residence: string;
  occupation: string;
  hobbies: string[];
  projects: string[];
  interests: string[];
  updatedAt: Timestamp;
}
```

- **検索対象外**。毎回プロンプトに投入する（件数が少なく、常に必要な文脈のため）。
- ユーザーのみが編集。AI による自動更新は行わない（誤学習を避ける）。
- ドキュメントID = `uid` にして取得を1リードで済ませる。

### 3.3 `longTermMemories/{autoId}`

```ts
{
  userId: string;
  fact: string;              // 三人称・現在形の短文
  category: MemoryCategory;  // profile|project|agriculture|work|health|family|goal|education|travel|other
  importance: number;        // 0-100
  useCount: number;          // プロンプト採用回数
  keywords: string[];        // 正規化済み検索キー（最大10）
  sourceMessageId: string|null;
  conversationId: string|null;
  createdAt: Timestamp;
  lastUsedAt: Timestamp|null;
  active: boolean;           // false で検索・投入の対象外
}
```

設計判断:

- `keywords` は**保存時と検索時で同じ正規化関数**（`normalizeKeyword`）を通す。NFKC + 小文字化 + 空白/記号除去により「イチゴ」「いちご」「イチゴ。」を同一視する。
- `importance` は「保存可否」と「フォールバック順」の両方に使う。
- `useCount` / `lastUsedAt` は将来の減衰・整理（記憶の圧縮）に使う。v1 では表示のみ。

### 3.4 `messages/{autoId}`

```ts
{
  userId: string;
  conversationId: string;
  role: "user" | "assistant" | "system";
  content: string;
  usedMemoryIds: string[];        // 応答生成で参照した記憶
  extractedMemoryIds: string[];   // この発言から保存された記憶
  createdAt: Timestamp;
}
```

- `usedMemoryIds` を保存することで「なぜその応答になったか」を後から検証できる（説明可能性）。
- クライアントは `create` と `delete` のみ。`update` は禁止。

### 3.5 `events/{autoId}`

日付を持つ出来事（作付け・出荷・締切など）。`longTermMemories` と分ける理由は、**時系列で並べ替える／将来カレンダー表示する**ため。

### 3.6 `sessionSummaries/{autoId}`

```ts
{
  userId, conversationId,
  summary: string,             // 400-600字、三人称
  keyTopics: string[],
  generatedMemories: string[],
  fromMessageCount: number,
  toMessageCount: number,
  createdAt: Timestamp,
}
```

- `conversations.summarizedUpTo` を進捗カーソルとして使い、**未要約メッセージが50件たまるごと**に生成する。
- 直近の要約は `/api/chat` の文脈ブロックに含める（長い会話の「遠い記憶」を低コストで保持する層）。

### 3.7 インデックス

`firebase/firestore.indexes.json` に定義。特に重要なのは:

| 用途 | 複合インデックス |
| --- | --- |
| 記憶検索 | `userId ASC, active ASC, keywords ARRAY(CONTAINS)` |
| 記憶フォールバック | `userId ASC, active ASC, importance DESC` |
| 直近メッセージ | `conversationId ASC, userId ASC, createdAt (ASC/DESC)` |
| 会話一覧 | `userId ASC, lastMessageAt DESC` |

---

## 4. 処理フロー

### 4.1 メッセージ送信

```
1. クライアント: conversations が無ければ作成（title = 先頭40字）
2. クライアント: messages/{id} を create（role=user, serverTimestamp）
2'. クライアント: conversations の messageCount +1, lastMessageAt 更新
3. クライアント: POST /api/chat { conversationId, messageId }
4. サーバ: IDトークン検証 → 会話/メッセージの所有者検証
5. サーバ: プロフィール取得 / 最新要約取得 / 記憶検索（並列）
6. サーバ: 直近30メッセージ取得（最新入力は除外）
6. サーバ: contents を固定順序で構築
7. サーバ: Gemini generateContentStream → ReadableStream で逐次返却
8. サーバ: 完了時に assistant メッセージを保存 + messageCount 加算 + useCount 更新
8'. クライアント: ストリーム終了後に /api/memory/extract を投げる（非ブロッキング）
9. サーバ(extract): 記憶抽出 → 重複排除 → 保存 → 50件判定 → 要約生成
```

**なぜ記憶抽出をチャット応答と分離したか**

- 応答レイテンシに抽出コスト（1〜3秒）を載せない。
- 抽出失敗がチャット体験を壊さない（失敗しても応答は残る）。
- クライアントから再試行でき、`/api/memory/extract` 単体でテスト可能。
- `after()` のようなレスポンス後実行に依存しないため、サーバレス環境で挙動が安定する。

### 4.2 記憶検索（3層）

```
入力
 ├─ キーワード抽出 (Gemini utility, JSON)
 │    └ 失敗/0件 → ローカル抽出 (漢字/カタカナ/英数の連続, ストップワード除去)
 ├─ Firestore: 各キーワードで array-contains, 各20件 → id でマージ
 │    └ 0件 → 重要度降順 Top20 (フォールバック)
 ├─ Gemini 再ランキング (候補 ≤20, relevance 0-100, <40 は除外)
 │    └ 失敗 → 重要度順 Top10
 └─ Top10 を文脈に投入 + useCount/lastUsedAt 更新
```

コスト最適化:

- 再ランキングは候補が1件以下ならスキップ。
- キーワード検索は最大6キーワード（Firestore の読み取り回数を抑制）。
- 1メッセージあたりの Gemini 呼び出しは **最大4回**（keywords / rerank / chat / extract）。要約は50件ごと。

### 4.3 プロンプト構造

```
[systemInstruction]
あなたは「Memoria」という…（役割・記憶の扱い・応答スタイル）

[user]  <context>
        ## ユーザープロフィール
        - 居住地: 香川県高松市
        - 職業: イチゴ農家
        ## 関連する長期記憶（重要度順）
        1. [農業 / 重要度95] 香川県でイチゴを栽培している
        ## この会話のこれまでの流れ（要約）
        …
        </context>

[model] 参照情報を読み込みました。この内容を前提に会話します。

[user] …直近メッセージ（最大30）…
[model] …
[user] 最新入力
```

- 文脈ブロックを最初の user ターンに置き、model のACKを挟むことで、**履歴とコンテキストの混同を防ぐ**。
- システムプロンプトは `systemInstruction` に分離（Gemini の推奨）。

---

## 5. セキュリティ設計

| 脅威 | 対策 |
| --- | --- |
| 他人のデータ閲覧 | Rules の `userId` 一致 + 全クエリに `userId` 条件。Admin は API 内で所有者を再検証 |
| 他ユーザーの会話IDを指定した API 呼び出し | `conversations.userId` / `messages.userId` をサーバで照合し 404 |
| AI 応答の改ざん | `messages.update` を Rules で全面禁止 |
| 記憶の大量投入 | `messages.create` の文字数上限 20,000、抽出は1回5件まで |
| プロフィールへのスクリプト混入 | React の自動エスケープ + `dangerouslySetInnerHTML` 不使用 |
| APIキー漏洩 | `NEXT_PUBLIC_` をサーバ用に付けない。`.env*` を gitignore |
| トークン失効 | `verifyIdToken(token, true)` |

### 未対応（公開前に推奨）

- レート制限（IP / uid 単位）。Vercel WAF か Upstash Ratelimit。
- App Check（不正クライアントの遮断）。
- 監査ログ、利用上限（1日の Gemini 呼び出し回数）。

---

## 6. コストと無料枠の目安

| 項目 | 目安 |
| --- | --- |
| Firestore reads | 送信1回あたり ≈ 30〜40（履歴30 + 記憶検索 + プロフィール）。無料枠 50,000/日 |
| Firestore writes | 送信1回あたり ≈ 4〜8（user msg, assistant msg, conv×2, 記憶0〜3） |
| Gemini (flash-lite) | keywords + rerank + extract で 3リクエスト/送信 |
| Gemini (flash) | chat 1リクエスト/送信 |

無料枠を超えやすいのは Gemini の RPM/RPD。`GEMINI_UTILITY_MODEL` を flash-lite に固定し、
`MEMORY_SEARCH_LIMIT` を下げることで調整できます。

---

## 7. 主要モジュール

| ファイル | 責務 |
| --- | --- |
| `src/lib/chat/prompt.ts` | システムプロンプト、文脈ブロック、contents の固定順序 |
| `src/lib/memory/keywords.ts` | 正規化、Gemini 抽出、ローカルフォールバック |
| `src/lib/memory/search.ts` | Firestore 検索、再ランキング、利用統計更新 |
| `src/lib/memory/extract.ts` | 抽出スキーマ、重要度フィルタ、重複排除、永続化 |
| `src/lib/memory/summarize.ts` | プロフィール取得、最新要約、50件ごとの要約生成 |
| `src/app/api/chat/route.ts` | ストリーミング生成と応答保存 |
| `src/app/api/memory/extract/route.ts` | 抽出 API |
| `src/hooks/*` | Firestore 購読と CRUD |

---

## 8. テスト方針（v1 で用意すべき最小セット）

1. **Rules テスト**（Firebase Emulator + `@firebase/rules-unit-testing`）
   - 他人の `longTermMemories` が読めない / 書けない
   - `messages.update` が拒否される
   - `userId` を偽装した create が拒否される
2. **抽出の単体テスト**
   - 重要度 < 60 が落ちる
   - 表記ゆれ重複（「イチゴ」/「いちご」）が弾かれる
3. **E2E（Playwright）**
   - ログイン → 送信 → 記憶保存 → 別会話で参照

---

## 9. 既知の制約

- 記憶検索はキーワード一致に依存するため、**語彙が完全に異なる言い換え**はヒットしない（再ランキングはヒット済み候補のみ対象）。v5 でベクトル検索を併用予定。
- 1会話の履歴は直近200件のみ購読。それ以前は `sessionSummaries` が担う。
- 記憶の重複判定は正規化文字列の包含率による近似。意味的重複は v2 でクラスタリング予定。
- 会話削除はメッセージを最大500件までクライアントから削除する（それ以上は残る可能性）。v2 でサーバ側の一括削除に移行。
