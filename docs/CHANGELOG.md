# CHANGELOG

## v1.1.0 — Story Chat UI (2026-12)

### 追加

- **ストーリーチャットUI**: ヘッダー（シナリオ名 / キャラクター名）、メインビジュアル（画面上部38dvh）、
  地の文＋セリフのストーリー表示、下部固定の入力欄。
- **`/settings/story`**: シナリオ名・キャラクター名・背景画像URL・キャラクター画像URL の編集とプレビュー。
- **`storySettings` コレクション**（1ユーザー1件）と Firestore Rules。
- **ストーリーモードのシステムプロンプト**（`buildStorySystemPrompt`）。
- **`src/lib/story/parse.ts`**: 応答を「話者 / 地の文 / セリフ」に分解する純関数（サーバ・クライアント共用）。
- 会話ごとの表示モード切替（`conversations.storyMode`、未設定 = true）。
- ガラスモーフィズム用ユーティリティ（`.glass` / `.glass-strong`）とストーリー用明朝体（`.story-serif`）。

### 変更

- `/api/chat`: ストーリーモード時にプロンプトを差し替え、保存時に `characterName` / `sceneDescription` /
  `storyMode` を付与（**既存フィールドは不変**）。
- アプリバージョン `1.1.0`。Service Worker のキャッシュ版を `v1.1.0` に更新（旧キャッシュは activate で削除）。
- サイドバーに「ストーリー設定」を追加。

### 維持（非破壊）

- Authentication / Firestore / LongTermMemory / Profile / Gemini / PWA / 既存データ構造。
- 記憶検索とプロンプトの投入順序（Profile → LTM Top10 → Recent 30 → 最新入力）。
- 既存メッセージの `content` と既存会話（`storyMode` 未設定は true として表示）。
- 通常チャット表示は切替ボタンで利用可能（`storyMode: false` を保存）。

---

## v1.0.0 — 初回リリース

- Google ログイン（Firebase Auth）
- チャット（ストリーミング応答 / 会話一覧 / 3カラム）
- 長期記憶の抽出（重要度60以上）・検索（キーワード→Firestore→Gemini再ランキング→Top10）・編集
- プロフィール管理 / イベント / 50メッセージごとのセッション要約
- PWA（manifest / Service Worker / オフライン / インストール / 更新通知）
