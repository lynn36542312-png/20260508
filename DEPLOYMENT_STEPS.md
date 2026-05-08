# 部署步驟極簡版

## 本地測試

```bash
cd worker
npm install
cp .dev.vars.example .dev.vars
npm run dev
```

另開 terminal：

```bash
cd frontend
npm install
cp .env.example .env.local
npm run dev
```

## Cloudflare Worker

```bash
cd worker
npx wrangler login
npx wrangler secret put RESEND_API_KEY
npx wrangler secret put GEMINI_API_KEY
npx wrangler deploy
```

## Cloudflare Pages

1. 把整包推到 GitHub
2. Cloudflare Pages → Connect Git
3. Root directory：`frontend`
4. Build command：`npm run build`
5. Output：`dist`
6. 設定環境變數：

```bash
VITE_API_BASE_URL=https://你的-worker-url.workers.dev
```
