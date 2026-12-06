# Memoria — 忘れないAI

会話から重要情報を抽出し、長期記憶として蓄積・検索・再利用するパーソナルAIチャット。
Next.js 15 (App Router) / TypeScript / Tailwind CSS / shadcn/ui / Firebase / Gemini API で構成し、
**PWA としてスマホのホーム画面にインストールして使える**ところまで実装しています。

**Version v1.1.0** — Story Chat UI

> スコープは **Googleログイン・チャット・長期記憶抽出・記憶編集・プロフィール管理** の5機能です。
> v1.1 でチャット画面を **ストーリーチャットUI**（背景画像 / キャラクター画像 / 地の文＋セリフ表示）へ刷新しました。
> 画像生成・複数キャラクター・LINE連携・音声会話は実装していません（v2〜v5 の拡張ポイントとして設計）。

---

## 目次

1. [できること](#できること)
2. [アーキテクチャ概要](#アーキテクチャ概要)
3. [ディレクトリ構成](#ディレクトリ構成)
4. [セットアップ手順](#セットアップ手順)
5. [環境変数一覧](#環境変数一覧)
6. [Firestore スキーマ](#firestore-スキーマ)
7. [長期記憶の仕組み](#長期記憶の仕組み)
8. [セキュリティ](#セキュリティ)
9. [Vercel デプロイ手順](#vercel-デプロイ手順)
10. [トラブルシューティング](#トラブルシューティング)
11. [拡張ロードマップ](#拡張ロードマップ)

---

## できること

| 機能 | 内容 |
| --- | --- |
| Google ログイン | Firebase Authentication のポップアップ認証。初回ログインで `users/{uid}` と `profiles/{uid}` を自動作成 |
| チャット | ストリーミング応答、会話一覧、会話削除、ChatGPT風3カラムレイアウト |
| 長期記憶抽出 | ユーザー発言ごとに Gemini が `{fact, category, importance, keywords}` を抽出し、重要度60以上のみ保存 |
| 記憶検索 | キーワード抽出 → Firestore `array-contains` 検索（上位20件）→ Gemini 再ランキング → Top10 をプロンプト投入 |
| 記憶編集 | 一覧・検索・カテゴリ絞り込み・編集・無効化・削除 |
| プロフィール管理 | 居住地 / 職業 / 趣味 / プロジェクト / 関心事 を手動管理。毎回プロンプトに投入 |
| セッション要約 | 50メッセージごとに要約・主要トピック・新規記憶を `sessionSummaries` に保存 |
| PWA | manifest / Service Worker / オフライン対応 / ホーム画面追加 / standalone 起動 / 更新通知 |
| モバイル最適化 | チャット全画面 + 会話一覧は左ドロワー、記憶・プロフィールは右ドロワー。PCは3カラム |
| ストーリーチャット (v1.1) | シナリオ名 / キャラクター名ヘッダー、上部40%に背景＋キャラクター、地の文とセリフの分離表示 |
| ストーリー設定 (v1.1) | `/settings/story` でシナリオ名・キャラクター名・背景/キャラクター画像URLを編集（`storySettings`） |

---

## アーキテクチャ概要

```
ブラウザ (Next.js App Router / Client Components)
 ├─ Firebase Auth (Googleログイン, IDトークン保持)
 ├─ Firestore Client SDK (会話・メッセージ・記憶のリアルタイム購読 / 記憶CRUD)
 │    └─ Firestore Security Rules で「本人のみ」を強制
 └─ fetch("/api/*", Authorization: Bearer <ID Token>)
      │
      ▼
Next.js Route Handlers (Node.js runtime / Vercel Functions)
 ├─ Firebase Admin SDK (IDトークン検証・書き込み・集計)
 └─ Gemini API (@google/genai)
      ├─ /api/chat            : 文脈構築 → ストリーミング生成 → 応答保存
      └─ /api/memory/extract  : 記憶抽出 → 重複排除 → 保存 → セッション要約
```

**設計の要点**

- **書き込みの責務分離**: ユーザー発言はクライアントが Firestore に書き込み（即時UI反映）、AI応答と記憶はサーバ（Admin SDK）が書き込む。`messages` のクライアント更新は Rules で禁止。
- **APIキーを露出しない**: Gemini API キーと Admin 資格情報はサーバ専用。ブラウザには Firebase の公開設定のみ。
- **無料枠前提**: ベクトルDBを使わず、`keywords[]` + Firestore 複合インデックス + Gemini 再ランキングで意味検索を代替。

---

## ディレクトリ構成

```
memoria/
├── .env.example
├── components.json                 # shadcn/ui 設定
├── next.config.ts
├── tailwind.config.ts
├── tsconfig.json
├── firebase/
│   ├── firebase.json               # Emulator / deploy 設定
│   ├── firestore.rules             # セキュリティルール
│   └── firestore.indexes.json      # 複合インデックス定義
├── docs/
│   ├── ARCHITECTURE.md             # 開発者向け設計書
│   ├── PWA.md                      # PWA / モバイル設計
│   ├── STORY.md                    # v1.1 ストーリーチャット設計
│   ├── CHANGELOG.md                # 変更履歴
│   └── ROADMAP.md                  # v2〜v5 拡張計画
├── public/
│   ├── manifest.json               # PWAマニフェスト
│   ├── sw.js                       # Service Worker
│   ├── offline.html                # オフライン用ページ
│   ├── favicon.ico
│   ├── og.png
│   └── icons/                      # 192 / 512 / maskable / apple-touch
├── scripts/
│   └── generate-icons.py           # アイコン一括生成 (npm run icons)
├── src/
│   ├── app/
│   │   ├── layout.tsx              # ルートレイアウト / メタデータ
│   │   ├── providers.tsx           # Theme + Auth + Toaster
│   │   ├── globals.css             # デザイントークン
│   │   ├── page.tsx                # ランディング
│   │   ├── login/page.tsx          # Googleログイン
│   │   ├── (app)/                  # 認証必須レイアウト
│   │   │   ├── layout.tsx          # 認証ガード + AppShell
│   │   │   ├── chat/page.tsx       # 新規会話
│   │   │   ├── chat/[conversationId]/page.tsx
│   │   │   ├── memories/page.tsx   # 記憶編集
│   │   │   ├── profile/page.tsx    # プロフィール
│   │   │   └── settings/story/page.tsx  # ストーリー設定 (v1.1)
│   │   └── api/
│   │       ├── chat/route.ts       # ストリーミング応答
│   │       ├── memory/extract/route.ts
│   │       └── health/route.ts
│   ├── components/
│   │   ├── ui/                     # shadcn/ui プリミティブ (sheet 含む)
│   │   ├── layout/                 # AppShell / 会話一覧 / ドロワー
│   │   ├── chat/                   # チャットUI・ストーリー表示・メモリーサイドバー
│   │   ├── memory/                 # 記憶一覧ビュー / 編集ダイアログ
│   │   ├── profile/                # プロフィールビュー
│   │   ├── pwa/                    # SW登録 / install prompt / 更新通知
│   │   └── markdown.tsx            # 軽量Markdownレンダラ
│   ├── hooks/                      # useAuth / useMessages / useMemories ...
│   ├── lib/
│   │   ├── firebase/               # client.ts (公開) / admin.ts (サーバ) / user-docs.ts
│   │   ├── auth/server.ts          # IDトークン検証
│   │   ├── gemini/client.ts        # Geminiクライアント + JSONスキーマ
│   │   ├── story/
│   │   │   ├── defaults.ts         # 初期値 / URLサニタイズ
│   │   │   ├── parse.ts            # 応答パーサ (地の文 / セリフ)
│   │   │   └── settings.server.ts  # storySettings 読み込み
│   │   ├── memory/
│   │   │   ├── keywords.ts         # キーワード抽出 (+ローカルフォールバック)
│   │   │   ├── search.ts           # 検索 → 再ランキング
│   │   │   ├── extract.ts          # 記憶抽出 → 重複排除 → 保存
│   │   │   └── summarize.ts        # セッション要約
│   │   ├── chat/prompt.ts          # システムプロンプト + 文脈構築
│   │   ├── api/client.ts           # 認証付き fetch
│   │   ├── types.ts                # ドメイン型
│   │   └── utils.ts
│   └── (hooks/components は上記に含む)
└── package.json
```

---

## セットアップ手順

### 0. 前提

- Node.js 20 以上（推奨 22）
- Google アカウント
- Firebase プロジェクト（無料 Spark プランで可。Functions を使わないため Blaze 不要）
- Gemini API キー（[Google AI Studio](https://aistudio.google.com/apikey)）

### 1. 依存関係のインストール

```bash
npm install
```

### 2. Firebase プロジェクトの作成

1. [Firebase Console](https://console.firebase.google.com/) で「プロジェクトを追加」
2. **Authentication → ログイン方法 → Google** を有効化（サポートメールを設定）
3. **Firestore Database** を作成（ロケーション: `asia-northeast1` 推奨、本番モードで開始）
4. **プロジェクトの設定 → マイアプリ** で「ウェブアプリ」を追加し、`firebaseConfig` を取得

### 3. 認証済みドメインの追加

Authentication → Settings → 承認済みドメイン に以下を追加:

- `localhost`
- 本番ドメイン（例: `memoria.vercel.app`）

### 4. サービスアカウント（Admin SDK）の取得

Firebase Console → プロジェクトの設定 → **サービスアカウント** → 「新しい秘密鍵の生成」で JSON をダウンロード。
以下を `.env.local` に転記します。

- `project_id` → `FIREBASE_ADMIN_PROJECT_ID`
- `client_email` → `FIREBASE_ADMIN_CLIENT_EMAIL`
- `private_key` → `FIREBASE_ADMIN_PRIVATE_KEY`（`\n` を含む1行のままダブルクォートで囲む）

### 5. 環境変数の設定

```bash
cp .env.example .env.local
# .env.local を編集して各種キーを設定
```

### 6. セキュリティルール / インデックスのデプロイ

```bash
npm i -g firebase-tools        # 未導入の場合
firebase login
# .firebaserc の "your-firebase-project-id" を自分のプロジェクトIDに変更
firebase deploy --only firestore:rules,firestore:indexes
```

> インデックスは作成に数分かかります。初回クエリで `The query requires an index` が出た場合は、
> エラーメッセージ内のリンクから作成することもできます。

### 7. 起動

```bash
npm run dev
# http://localhost:3000
```

`http://localhost:3000/api/health` が `{"ok": true, ...}` を返せば環境変数は揃っています。

### 8. 動作確認シナリオ

1. Google でログイン
2. 「香川県でイチゴを栽培しています」と送信
3. 応答後、右上のトーストに「記憶を1件保存しました」が出る
4. 右側メモリーサイドバーの「長期記憶」が 1 になる
5. 別の会話を開いて「私の仕事について覚えてる？」と聞くと、記憶を参照した応答が返る
6. 「記憶」画面で内容を編集・無効化・削除できる

---

## 環境変数一覧

| 変数 | 必須 | 公開範囲 | 説明 |
| --- | --- | --- | --- |
| `NEXT_PUBLIC_FIREBASE_API_KEY` | ○ | ブラウザ | Firebase Web API キー |
| `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN` | ○ | ブラウザ | `<project>.firebaseapp.com` |
| `NEXT_PUBLIC_FIREBASE_PROJECT_ID` | ○ | ブラウザ | プロジェクトID |
| `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET` | ○ | ブラウザ | `<project>.appspot.com` |
| `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID` | ○ | ブラウザ | 送信者ID |
| `NEXT_PUBLIC_FIREBASE_APP_ID` | ○ | ブラウザ | アプリID |
| `FIREBASE_ADMIN_PROJECT_ID` | ○ | サーバのみ | サービスアカウントの `project_id` |
| `FIREBASE_ADMIN_CLIENT_EMAIL` | ○ | サーバのみ | サービスアカウントの `client_email` |
| `FIREBASE_ADMIN_PRIVATE_KEY` | ○ | サーバのみ | 秘密鍵（`\n` をそのまま、全体を `"` で囲む） |
| `GEMINI_API_KEY` | ○ | サーバのみ | Google AI Studio の API キー |
| `GEMINI_CHAT_MODEL` | – | サーバのみ | 既定 `gemini-2.5-flash` |
| `GEMINI_UTILITY_MODEL` | – | サーバのみ | 既定 `gemini-2.5-flash-lite` |
| `MEMORY_MIN_IMPORTANCE` | – | サーバのみ | 既定 `60` |
| `SESSION_SUMMARY_INTERVAL` | – | サーバのみ | 既定 `50` |
| `MEMORY_SEARCH_LIMIT` | – | サーバのみ | 既定 `20` |
| `MEMORY_CONTEXT_LIMIT` | – | サーバのみ | 既定 `10` |
| `RECENT_MESSAGE_LIMIT` | – | サーバのみ | 既定 `30` |

> `NEXT_PUBLIC_` 接頭辞の値はビルド時にバンドルされ公開されます。**サーバ専用の値には絶対に付けないでください。**

---

## Firestore スキーマ

すべてトップレベルのコレクションで、`userId` による所有者判定を行います（詳細は [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)）。

| コレクション | ドキュメントID | 主なフィールド |
| --- | --- | --- |
| `users` | `uid` | `uid, email, displayName, photoURL, createdAt, lastActiveAt` |
| `profiles` | `uid` | `userId, residence, occupation, hobbies[], projects[], interests[], updatedAt` |
| `longTermMemories` | 自動ID | `userId, fact, category, importance, useCount, keywords[], sourceMessageId, conversationId, createdAt, lastUsedAt, active` |
| `events` | 自動ID | `userId, title, description, date, category, importance, sourceMessageId, conversationId, createdAt` |
| `conversations` | 自動ID | `userId, title, messageCount, summarizedUpTo, lastMessageAt, createdAt` |
| `messages` | 自動ID | `userId, conversationId, role, content, usedMemoryIds[], extractedMemoryIds[], createdAt` |
| `sessionSummaries` | 自動ID | `userId, conversationId, summary, keyTopics[], generatedMemories[], fromMessageCount, toMessageCount, createdAt` |
| `storySettings` | `uid` | **v1.1 追加** `userId, scenarioName, characterName, backgroundImageUrl, characterImageUrl, updatedAt` |

### v1.1 で追加された任意フィールド（既存データはそのまま有効）

| コレクション | フィールド | 説明 |
| --- | --- | --- |
| `conversations` | `storyMode?: boolean` | ストーリー表示か。未設定 = `true` |
| `messages` | `storyMode?: boolean` | 生成時の表示モード |
| `messages` | `characterName?: string` | 話者名 |
| `messages` | `sceneDescription?: string` | 情景描写（最初の地の文） |

---

## 長期記憶の仕組み

### 抽出（会話のたびに実行）

```
ユーザー発言 + 直近6メッセージ
   ↓ Gemini (utility model, JSONスキーマ)
{ fact, category, importance, keywords[] } × 最大5件 + events × 最大3件
   ↓ 重要度 >= 60 のみ / 既存記憶との重複排除 (正規化した包含率 >= 0.8 はスキップ)
Firestore: longTermMemories / events
```

### 検索（応答生成のたびに実行）

```
最新入力
  ↓ 1. キーワード抽出 (Gemini / 失敗時はローカル正規表現フォールバック)
  ↓ 2. Firestore: userId + active + keywords array-contains (キーワードごと、各20件)
  ↓    ヒット0件なら importance 降順のフォールバック
  ↓ 3. 候補をマージ (最大20件)
  ↓ 4. Gemini 再ランキング (関連度0-100、40未満は除外)
  ↓ 5. Top10 をプロフィールと共にプロンプト投入
```

### プロンプトの固定順序

1. システムプロンプト（`config.systemInstruction`）
2. プロフィール
3. 関連長期記憶 Top10（+ 直近のセッション要約）
4. 最近30メッセージ
5. 最新入力

この順序は `src/lib/chat/prompt.ts` の `buildContents()` に集約しています。

---

## セキュリティ

- **Firestore Rules**: すべてのコレクションで `resource.data.userId == request.auth.uid` を要求。`messages` の `update` は全面禁止（AI応答・記憶IDはサーバのみが書く）。
- **IDトークン検証**: `/api/*` は `Authorization: Bearer <ID Token>` を Admin SDK で `verifyIdToken(token, true)`（失効チェック付き）してから処理。
- **所有者の再確認**: API 側でも `conversationId` / `messageId` の `userId` を検証（クライアント改ざん対策）。
- **APIキー**: Gemini / Admin 資格情報はサーバ専用。`NEXT_PUBLIC_` を付けない。
- **XSS**: アシスタント応答は `dangerouslySetInnerHTML` を使わない軽量パーサで描画。
- **レート制限**: v1 では未実装。公開前に Vercel の WAF か Upstash Ratelimit の導入を推奨（[docs/ROADMAP.md](docs/ROADMAP.md)）。

---

## PWA / スマホ利用

スマホを第一に設計しています。ホーム画面に追加すると、ブラウザUIのない全画面アプリとして起動します。

| 項目 | 実装 |
| --- | --- |
| `manifest.json` | `start_url: /chat` / `standalone` / ショートカット / maskable アイコン |
| Service Worker | アプリシェルのプリキャッシュ、画面遷移は network-first、`/api/*` はキャッシュ禁止 |
| オフライン | オフライン時は `/offline.html` を表示。オンライン復帰で自動リロード |
| インストール | `beforeinstallprompt` を保持してバナー / サイドバーのボタンから実行。iOS は手順を表示 |
| スタンドアロン | `display-mode: standalone` を検出してバナーを抑制、セーフエリアに対応 |
| 更新 | 新ビルド検知で「更新」バー → `SKIP_WAITING` → リロード |
| アイコン | 192 / 512 (any + maskable) / apple-touch 180 / favicon。`npm run icons` で再生成 |

### レイアウト

- **PC (xl 以上)**: 左=会話一覧 / 中央=チャット / 右=記憶サイドバー
- **タブレット**: 左=会話一覧 / 中央=チャット（記憶は右ドロワー）
- **スマホ**: チャット全画面。左上のメニュー = 会話一覧ドロワー、右上のアイコン = 記憶・プロフィールドロワー

### 動作確認

```bash
npm run build && npm start
```

1. DevTools → Application → Manifest / Service Workers が有効か
2. Network を `Offline` にしてリロード → オフラインページが出るか
3. 実機 Android Chrome で「ホーム画面に追加」、iOS Safari で「共有 → ホーム画面に追加」
4. 追加後、ブラウザUIなしで起動し、`Version v1.0.0` がサイドバー下部に出るか

詳細は [docs/PWA.md](docs/PWA.md) を参照してください。

---

### 1. リポジトリを push

```bash
git init && git add -A && git commit -m "feat: memoria v1"
gh repo create memoria --private --source=. --push
```

### 2. Vercel にインポート

[vercel.com/new](https://vercel.com/new) → リポジトリを選択 → Framework Preset は **Next.js** のまま。

### 3. 環境変数を登録

Project Settings → **Environment Variables** に `.env.local` と同じ値を登録（Production / Preview / Development すべて）。

> `FIREBASE_ADMIN_PRIVATE_KEY` は改行を含むため、Vercel の UI では `\n` を含む1行のまま貼り付けます。
> コード側で `\n` → 実改行に復元しています（`src/lib/firebase/admin.ts`）。

### 4. デプロイ

```bash
vercel --prod
# または Dashboard の Deploy
```

### 5. デプロイ後の必須設定

1. Firebase Authentication → 承認済みドメインに `<project>.vercel.app` を追加
2. `https://<project>.vercel.app/api/health` が `{"ok": true}` を返すことを確認
3. Google ログイン → チャット送信 → 記憶保存までを一通り確認

### 6. 関数のタイムアウト

`/api/chat` と `/api/memory/extract` は `maxDuration = 60` を宣言しています。
Vercel Hobby プランは最大 60 秒のため、長い応答でも収まります。Pro 以上なら 300 秒まで延長可能です。

---

## トラブルシューティング

| 症状 | 原因と対処 |
| --- | --- |
| `auth/invalid-api-key` | `NEXT_PUBLIC_FIREBASE_*` が未設定、または `.env.local` を読み込んでいない（再起動が必要） |
| `auth/unauthorized-domain` | Firebase の承認済みドメインに `localhost` / 本番ドメインを追加 |
| `The query requires an index` | `firebase deploy --only firestore:indexes` を実行、またはエラー内リンクから作成 |
| `Missing or insufficient permissions` | Rules 未デプロイ、またはクエリに `where("userId","==",uid)` が無い |
| 記憶が保存されない | `MEMORY_MIN_IMPORTANCE`（既定60）未満だった可能性。`/api/memory/extract` のレスポンスとサーバログを確認 |
| `GEMINI_API_KEY が未設定` | `.env.local` に設定し dev サーバを再起動 |
| 応答が途中で止まる | `maxDuration` / ネットワークを確認。ストリーム途中のエラーは本文にメッセージを追記して保存します |
| 秘密鍵のエラー (`DECODER routines`) | `FIREBASE_ADMIN_PRIVATE_KEY` の改行が欠落。`\n` を含む1行のまま設定する |

---

## 拡張ロードマップ

v2〜v5 の具体的な拡張ポイントは [docs/ROADMAP.md](docs/ROADMAP.md) を参照してください。

- **v2**: キャラクター機能（ペルソナ・口調）、記憶の自動マージ、ピン留め
- **v3**: シナリオ機能（分岐会話）、画像生成（Imagen）
- **v4**: LINE 連携（Messaging API + Webhook）
- **v5**: 音声会話（Gemini Live API）、ベクトル検索の併用

---

## ライセンス

Private / 個人利用を想定しています。
