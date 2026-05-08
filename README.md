# Google 方案查詢與報價助理：完整前後端版本

這是一個可直接執行的內部業務報價助理專案，包含：

- `frontend/`：React + Vite + Tailwind 前端
- `worker/`：Cloudflare Worker + Hono 後端 API

## 功能

- Chatbot mock / 可接 Gemini API
- Chat 關鍵字觸發比較表與 inline form
- Google 方案比較表區塊
- 完整 4 區塊表單
- Email 預覽與可編輯內容
- Resend 真實寄信 API 入口
- 右上角設定面板，可改 PM Email、官方來源 URL、提示文字

## 本機啟動

### 1. 啟動後端 Worker

```bash
cd worker
npm install
cp .dev.vars.example .dev.vars
npm run dev
```

後端預設跑在：

```bash
http://127.0.0.1:8787
```

### 2. 啟動前端

另開一個 terminal：

```bash
cd frontend
npm install
cp .env.example .env.local
npm run dev
```

前端預設跑在：

```bash
http://localhost:5173
```

## 部署到 Cloudflare

### 後端 Worker

```bash
cd worker
npm install
npx wrangler login
npx wrangler secret put GEMINI_API_KEY
npx wrangler secret put RESEND_API_KEY
npx wrangler deploy
```

如果暫時不接 Gemini 或 Resend，可以不設 secret，系統會走 mock。

### 前端 Pages

```bash
cd frontend
npm install
npm run build
```

Cloudflare Pages 設定：

- Framework preset：Vite
- Build command：`npm run build`
- Build output directory：`dist`
- Environment variable：`VITE_API_BASE_URL=https://你的-worker-url.workers.dev`

## Email 目前怎麼運作

- 沒設定 `RESEND_API_KEY`：按確認送出會提醒你目前未啟用真實寄信，可複製 Email。
- 有設定 `RESEND_API_KEY` 與 `RESEND_FROM_EMAIL`：會透過 Resend API 寄給 PM。

## 修改 PM Email

前端右上角點「設定」即可修改，會存到瀏覽器 localStorage。

## 重要提醒

這包已經是可跑版本，但 Google 官方比較表資料目前是 demo 表格。若要真正「不寫死」，後續應新增：

1. 管理員可上傳 Google 官方文件 / 貼 URL
2. 後端定期擷取或由 PM 手動更新資料
3. 將比較資料存在 D1 或 JSON config
