# v2〜v5 拡張計画

v1 は「長期記憶に強いチャット」に絞り、PWA としてスマホで使える品質まで仕上げています。
ここでは、v1 のデータモデルとプロンプト基盤を壊さずに拡張するための接続点を示します。

---

## v2 — ライフログ / タイムライン / タグ管理

### 目的

「記憶」を点ではなく線で見せる。日々の出来事を時系列で振り返れるようにする。

### 追加するデータ

```
events/{id}                     # 既存を拡張
{
  ...既存 (title, description, importance, date),
  tags: string[],               # v2 追加
  sourceType: "chat" | "manual" | "import",
  updatedAt: Timestamp
}

lifeLogs/{id}
{
  userId, date: "YYYY-MM-DD", type: "work"|"health"|"agriculture"|"learning"|"other",
  note, durationMinutes, tags: string[], eventId: string|null, createdAt
}

tags/{id}                       # タグの正規化テーブル
{ userId, name, normalized, color, usageCount }
```

### 実装ポイント

- **`events` は既に `date` を持つ**ため、タイムラインは `userId + date desc` のクエリだけで成立する（インデックス1本追加）。
- タグは `keywords` と分離する。`keywords` は「検索用の機械的な語」、`tags` は「ユーザーが意図的に付ける分類」。
- UI: 下部タブ（チャット / タイムライン / 記憶 / プロフィール）に拡張。PWA のショートカットにも「タイムライン」を追加。
- 抽出プロンプトに `tags` を追加（`EXTRACTION_SCHEMA` に配列を1つ足すだけ）。

---

## v3 — キャラクター / 感情管理 / 好感度

### 追加するデータ

```
characters/{id}
{
  userId, name, description, systemPrompt, tone, avatarUrl,
  firstMessage, isDefault, createdAt
}

characterStates/{characterId}    # ユーザー×キャラの関係性
{
  userId, characterId,
  affinity: number,              # 0-100
  mood: "neutral"|"happy"|"worried"|"excited",
  lastInteractionAt, interactionCount
}
```

### 実装ポイント

- **プロンプト組み立ての拡張点は1箇所**: `src/lib/chat/prompt.ts` の `SYSTEM_PROMPT` を
  `buildSystemPrompt(character, state)` に置き換える。記憶ブロックの順序は変えない。
- 口調が記憶の正確さを損なわないよう、システムプロンプト内に
  「記憶に基づく事実は口調より優先する」という制約節を必ず残す。
- `conversations.characterId` を追加（既存会話は `null` = デフォルト）。
- **好感度は記憶の重要度と混ぜない**。`affinity` は演出用の独立値とし、`longTermMemories.importance` には影響させない（記憶の品質を保つため）。
- 感情表現は応答の末尾にメタデータとして付け、UI 側でアバターの表情に反映する。

---

## v4 — 画像生成

### 追加するデータ

```
images/{id}
{ userId, prompt, storagePath, width, height, model, messageId, createdAt }

messages/{id}
{ ...既存, imageUrl?: string, imageId?: string }
```

### 実装ポイント

- `/api/image/generate` を新設。Gemini の画像生成モデルをサーバ側で呼び、Firebase Storage に保存して
  ダウンロードURLを返す（APIキーはクライアントに出さない）。
- **コスト制御が必須**: `users.imageQuota = { date, remaining }` を持ち、1日あたりの生成回数を制限。
- UI: コンポーザーに画像ボタン → プロンプト入力シート → 生成結果をメッセージに添付。
- SW のキャッシュ対象に Storage の画像を追加する場合は、`/api` ではなく Storage ドメインなので
  クロスオリジン扱いのまま（キャッシュしない）が安全。

---

## v5 — LINE 連携 / 音声会話

### LINE 連携

```
lineLinks/{lineUserId}
{ uid, linkedAt }
```

```
LINE Platform
  → POST /api/line/webhook
     1. X-Line-Signature を HMAC-SHA256 で検証
     2. lineUserId → lineLinks で uid を解決
     3. conversations (source="line") に保存
     4. コア生成関数を呼ぶ
     5. reply / push API で返信
```

**v1 のうちにやっておくべきリファクタ**: `/api/chat` のコア（記憶検索 → プロンプト構築 → 生成 → 保存）を
`src/lib/chat/generate.ts` の `generateReply({ userId, conversationId, text })` に抽出しておくと、
Web（ストリーム）と LINE（非ストリーム）で同じロジックを共有できます。

連携は「Webで6桁コードを発行 → LINEで送信」方式が最も実装しやすく、乗っ取りにも強い。

### 音声会話

```
ブラウザ: MediaRecorder → /api/voice/transcribe (Gemini 音声入力) → テキスト
        → 既存のチャットパイプライン
        → 応答を TTS で音声化 → <audio> 再生
```

- 低遅延が必要なら Gemini Live API（WebSocket）に切り替え。`messages.modality = "voice"` を追加。
- PWA のマイク権限は `manifest` ではなく実行時の `getUserMedia` で要求する（iOS はユーザー操作起点が必須）。

---

## 共通の設計原則

1. **記憶の品質を演出で汚さない** — 好感度・キャラクター・感情は `longTermMemories` に書き込まない。
2. **プロンプトの順序を固定し続ける** — システム → プロフィール → 記憶Top10 → 直近30 → 最新入力。
   キャラクターを足すときも、この順序の「システム」層に前置するだけにする。
3. **APIは `/api/*` に置く** — Service Worker がキャッシュしないゾーンに統一する。
4. **書き込み主体を守る** — AI生成物はサーバ（Admin SDK）。クライアントからの `messages.update` は禁止のまま。
5. **モバイルのヘッダーは1段だけ** — 新しい画面を足すときも `MobileMenuButton` を左に置き、独自の固定バーを増やさない。

---

## 実装順序の推奨

| フェーズ | 内容 | 前提 |
| --- | --- | --- |
| v1.1 | レート制限 / App Check / Rules テスト | 公開前に必須 |
| v2 | タグ → タイムライン → ライフログ入力 | `events` の拡張のみで開始可能 |
| v3 | キャラクター → 感情 → 好感度 | プロンプト層の分離 |
| v4 | 画像生成 | クォータ設計を先に |
| v5 | LINE → 音声 | `/api/chat` コアの抽出が前提 |
