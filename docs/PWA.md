# PWA / モバイル設計 — Memoria v1.0.0

スマホでの利用を第一に設計しています。このドキュメントは「なぜその実装なのか」と「どこを触れば変えられるか」をまとめたものです。

---

## 1. 成果物一覧

| 種別 | パス | 内容 |
| --- | --- | --- |
| マニフェスト | `public/manifest.json` | 名前 / アイコン / standalone / shortcuts |
| Service Worker | `public/sw.js` | プリキャッシュ・ランタイムキャッシュ・オフライン fallback |
| オフラインページ | `public/offline.html` | 単体で完結するHTML (CSSインライン) |
| アイコン | `public/icons/*` | 192 / 512 (any, maskable) / apple-touch 180 / 1024 |
| favicon | `public/favicon.ico` | 16 / 32 / 48 / 64 のマルチサイズ |
| OGP | `public/og.png` | 1200×630 |
| 登録処理 | `src/components/pwa/pwa-provider.tsx` | SW登録・install prompt・iOS判定 |
| 更新通知 | `src/components/pwa/pwa-update-toast.tsx` | 新バージョン検知バー |
| アイコン生成 | `scripts/generate-icons.py` | PIL で全サイズを再生成 (`npm run icons`) |

---

## 2. manifest.json

```json
{
  "start_url": "/chat",
  "scope": "/",
  "display": "standalone",
  "display_override": ["standalone", "minimal-ui"],
  "orientation": "portrait-primary",
  "theme_color": "#1b1713",
  "background_color": "#faf9f6"
}
```

- **`start_url: /chat`**: ホーム画面から起動したら即チャット。未ログインならレイアウトのガードが `/login` へ送る。
- **`scope: /`**: 全ページをアプリ内扱い。外部リンクはブラウザに逃がす。
- **`display_override`**: 非対応ブラウザでは `minimal-ui` にフォールバック。
- **shortcuts**: 長押しメニューから「新しい会話」「記憶」へ直行。
- **maskable**: Android の丸抜きでも欠けないよう、別画像（セーフゾーン80%）を用意。

---

## 3. Service Worker のキャッシュ戦略

| リクエスト | 戦略 | 理由 |
| --- | --- | --- |
| 画面遷移 (`mode: navigate`) | **network-first** → キャッシュ → `/offline.html` | 認証後ページを古いまま出さない。オフライン時のみキャッシュ |
| `/_next/static/*`, `/icons/*`, `favicon.ico`, `og.png` | **cache-first** | 内容がハッシュ付きで不変。再取得は無駄 |
| その他の同一オリジン GET | **stale-while-revalidate** | 体感速度と鮮度のバランス |
| `/api/*` | **キャッシュしない** | AI応答・認証系の誤配信を防ぐ（最重要） |
| クロスオリジン (Firebase / Gemini) | 素通し | SW の責務外。オフラインデータは Firestore SDK に任せる |

### バージョニング

`VERSION = "v1.0.0"` をキャッシュ名に含めています。リリース時はこの値を上げると、
`activate` で旧キャッシュが自動削除されます。

```js
const STATIC_CACHE = `memoria-static-${VERSION}`;
const RUNTIME_CACHE = `memoria-runtime-${VERSION}`;
```

### 更新フロー

1. 新ビルドをデプロイ → ブラウザが `sw.js` を再取得（`Cache-Control: max-age=0`）
2. 新しい SW が `installed` になる（既存の制御があるため待機）
3. `updatefound` → `memoria:update-available` イベント → 画面下部に「更新」バー
4. ユーザーが押す → `postMessage({type:"SKIP_WAITING"})` → `activate` → `controllerchange` でリロード

**自動 skipWaiting にしていない理由**: 生成中のストリームや入力中のテキストを勝手に破棄しないため。

---

## 4. インストール導線

```
beforeinstallprompt (Chrome / Edge / Android)
  → preventDefault してイベントを保持
  → InstallBanner / サイドバーの「ホーム画面に追加」で prompt() を呼ぶ
  → userChoice.accepted なら appinstalled が発火

iOS Safari (beforeinstallprompt 非対応)
  → UA + touch 判定で isIOS を立てる
  → 「共有 → ホーム画面に追加」の手順を表示

standalone 起動中
  → display-mode: standalone または navigator.standalone で判定し、バナーを出さない
```

「後で」を押すと `localStorage: memoria-install-dismissed=1` が立ち、以後バナーは出ません（サイドバーのボタンからはいつでも実行可能）。

---

## 5. モバイルレイアウト

### 画面構成

| 画面幅 | 構成 |
| --- | --- |
| `>= 1280px (xl)` | 左: 会話一覧 / 中央: チャット / 右: 記憶サイドバー |
| `768–1279px (md)` | 左: 会話一覧 / 中央: チャット（記憶はヘッダーのアイコン → 右ドロワー） |
| `< 768px` | チャット全画面。会話一覧 = 左ドロワー、記憶/プロフィール = 右ドロワー |

### ドロワー

- 実装は Radix Dialog ベースの `src/components/ui/sheet.tsx`（`side="left" | "right"`）。
- 左ドロワー: ロゴ / 新規会話 / 会話一覧 / 記憶・プロフィール / インストール / ユーザー / バージョン。
- 右ドロワー: 「記憶」「プロフィール」のタブ。`MemoriesView` / `ProfileView` を `variant="sheet"` で再利用。
- 会話を選ぶと自動で閉じる（`onNavigate`）。

### セーフエリア

- `viewport-fit=cover` を設定。
- ルートに `pt-[env(safe-area-inset-top)]`、コンポーザーに `pb-[calc(env(safe-area-inset-bottom)+10px)]`。
- これによりノッチ / ホームインジケータにUIがかからない。

### タッチ操作

- 送信ボタン・ヘッダーボタンは 40–44px。
- `enterKeyHint="send"`、IME 変換中の Enter は送信しない（`isComposing` 判定）。
- iOS の入力ズームを避けるため、入力欄は 16px 以上。

---

## 6. ローカルでの確認手順

```bash
npm run build && npm start
# http://localhost:3000
```

1. **DevTools → Application → Manifest**: 名前・アイコン・start_url が解決されること
2. **Application → Service Workers**: `activated and is running`
3. **Application → Cache Storage**: `memoria-static-v1.0.0` / `memoria-runtime-v1.0.0`
4. **Lighthouse → PWA**: installable / maskable icon
5. オフライン試験: DevTools の Network を `Offline` → リロード → `/offline.html` が表示される
6. 実機: Android Chrome の「ホーム画面に追加」、iOS Safari の共有メニュー

> `localhost` 以外では HTTPS が必須です（Service Worker の仕様）。Vercel は自動で HTTPS になります。

---

## 7. 変更するときのチェックリスト

- [ ] アイコンを変えた → `npm run icons` で全サイズ再生成（maskable のセーフゾーンを忘れない）
- [ ] リリースした → `public/sw.js` の `VERSION` を上げる
- [ ] ルーティングを変えた → `manifest.json` の `start_url` / `shortcuts` を確認
- [ ] 新しいAPIを足した → `/api/*` は SW がキャッシュしない（パスを `/api` 配下に置く）
- [ ] 画面を足した → モバイルではヘッダーに `MobileMenuButton` を置く
