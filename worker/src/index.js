import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { extractTextFromFile } from './utils/extractTextFromFile.ts';
import { splitIntoChunks } from './utils/splitIntoChunks.ts';
import { callGemini } from './utils/callGemini.ts';

const app = new Hono();

app.use(
  '*',
  cors({
    origin: '*',
    allowHeaders: ['Content-Type'],
    allowMethods: ['GET', 'POST', 'OPTIONS']
  })
);

app.get('/', (c) => c.json({ ok: true, service: 'Google Sales Assistant API' }));

function toNumber(value) {
  const num = Number(value);
  return Number.isFinite(num) ? num : NaN;
}

function stripHtmlToText(html) {
  const cleaned = String(html || '')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<\/(p|div|br|li|tr|h\d)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();

  return cleaned;
}

function extractHtmlTitle(html, fallback = '') {
  const match = String(html || '').match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  if (!match) return fallback;
  return stripHtmlToText(match[1]) || fallback;
}

app.post('/api/files/upload', async (c) => {
  if (!c.env.DB) return c.json({ ok: false, error: 'D1 binding DB is not configured' }, 501);

  const formData = await c.req.formData().catch(() => null);
  if (!formData) return c.json({ ok: false, error: 'Invalid multipart/form-data' }, 400);

  const file = formData.get('file');
  const brandId = toNumber(formData.get('brandId'));
  const sourceUrl = String(formData.get('sourceUrl') || '');

  if (!file || typeof file === 'string') return c.json({ ok: false, error: 'Missing file' }, 400);
  if (!Number.isFinite(brandId) || brandId <= 0) return c.json({ ok: false, error: 'Invalid brandId' }, 400);

  const buffer = await file.arrayBuffer();

  let text = '';
  try {
    text = await extractTextFromFile(file.name, buffer, c.env);
  } catch (error) {
    return c.json({ ok: false, error: String(error?.message || error) }, 400);
  }

  const fileResult = await c.env.DB.prepare(`
    INSERT INTO BrandFile (brand_id, filename, source_url, status)
    VALUES (?, ?, ?, ?)
  `)
    .bind(brandId, file.name, sourceUrl, 'parsed')
    .run();

  const fileId = fileResult?.meta?.last_row_id;

  const sourceResult = await c.env.DB.prepare(`
    INSERT INTO KnowledgeSource (brand_id, type, title, url, file_id)
    VALUES (?, ?, ?, ?, ?)
  `)
    .bind(brandId, 'file', file.name, sourceUrl, fileId)
    .run();

  const sourceId = sourceResult?.meta?.last_row_id;

  const chunks = splitIntoChunks(text, 500);

  if (chunks.length) {
    const statements = chunks.map((chunk) =>
      c.env.DB.prepare(`
        INSERT INTO KnowledgeChunk
        (brand_id, source_id, file_id, source_title, source_url, chunk_text)
        VALUES (?, ?, ?, ?, ?, ?)
      `).bind(brandId, sourceId, fileId, file.name, sourceUrl, chunk)
    );
    await c.env.DB.batch(statements);
  }

  return c.json({ ok: true, success: true, sourceId, fileId, chunks: chunks.length });
});

app.post('/api/files/import-url', async (c) => {
  if (!c.env.DB) return c.json({ ok: false, error: 'D1 binding DB is not configured' }, 501);

  const payload = await c.req.json().catch(() => ({}));
  const brandId = toNumber(payload.brandId);
  const url = String(payload.url || '').trim();
  const titleOverride = String(payload.title || '').trim();

  if (!Number.isFinite(brandId) || brandId <= 0) return c.json({ ok: false, error: 'Invalid brandId' }, 400);
  if (!url || !/^https?:\/\//i.test(url)) return c.json({ ok: false, error: 'Invalid url (must start with http/https)' }, 400);

  const res = await fetch(url, { headers: { 'User-Agent': 'google-sales-assistant-ingestion' } }).catch(() => null);
  if (!res || !res.ok) return c.json({ ok: false, error: `Fetch failed: ${res ? `HTTP ${res.status}` : 'network error'}` }, 400);

  const html = await res.text();
  const sourceTitle = titleOverride || extractHtmlTitle(html, url);
  const text = stripHtmlToText(html);

  const sourceResult = await c.env.DB.prepare(`
    INSERT INTO KnowledgeSource (brand_id, type, title, url, file_id)
    VALUES (?, ?, ?, ?, ?)
  `)
    .bind(brandId, 'url', sourceTitle, url, null)
    .run();

  const sourceId = sourceResult?.meta?.last_row_id;

  const chunks = splitIntoChunks(text, 500);
  if (chunks.length) {
    const statements = chunks.map((chunk) =>
      c.env.DB.prepare(`
        INSERT INTO KnowledgeChunk
        (brand_id, source_id, file_id, source_title, source_url, chunk_text)
        VALUES (?, ?, ?, ?, ?, ?)
      `).bind(brandId, sourceId, null, sourceTitle, url, chunk)
    );
    await c.env.DB.batch(statements);
  }

  return c.json({ ok: true, success: true, sourceId, chunks: chunks.length });
});

app.get('/api/knowledge/sources', async (c) => {
  if (!c.env.DB) return c.json({ ok: false, error: 'D1 binding DB is not configured' }, 501);

  const brandId = toNumber(c.req.query('brandId') || 1);
  if (!Number.isFinite(brandId) || brandId <= 0) return c.json({ ok: false, error: 'Invalid brandId' }, 400);

  const result = await c.env.DB.prepare(`
    SELECT
      s.id,
      s.brand_id,
      s.type,
      s.title,
      s.url,
      s.file_id,
      s.created_at,
      (
        SELECT COUNT(1)
        FROM KnowledgeChunk c
        WHERE c.source_id = s.id
      ) AS chunk_count
    FROM KnowledgeSource s
    WHERE s.brand_id = ?
    ORDER BY s.id DESC
  `)
    .bind(brandId)
    .all();

  return c.json({ ok: true, sources: result?.results || [] });
});

app.delete('/api/knowledge/sources/:id', async (c) => {
  if (!c.env.DB) return c.json({ ok: false, error: 'D1 binding DB is not configured' }, 501);

  const id = toNumber(c.req.param('id'));
  if (!Number.isFinite(id) || id <= 0) return c.json({ ok: false, error: 'Invalid id' }, 400);

  const source = await c.env.DB.prepare(`SELECT id, type, file_id FROM KnowledgeSource WHERE id = ?`).bind(id).first();
  if (!source) return c.json({ ok: false, error: 'Not found' }, 404);

  await c.env.DB.prepare(`DELETE FROM KnowledgeChunk WHERE source_id = ?`).bind(id).run();
  await c.env.DB.prepare(`DELETE FROM KnowledgeSource WHERE id = ?`).bind(id).run();

  if (source.file_id) {
    await c.env.DB.prepare(`DELETE FROM BrandFile WHERE id = ?`).bind(source.file_id).run();
  }

  return c.json({ ok: true, success: true });
});

app.post('/api/chat', async (c) => {
  const { message = '', brandId, config = {} } = await c.req.json().catch(() => ({}));
  const normalizedMessage = String(message || '').trim();
  const normalizedBrandId = toNumber(brandId ?? config?.brandId ?? 1);

  if (!normalizedMessage) return c.json({ ok: false, error: 'Missing message' }, 400);
  if (!Number.isFinite(normalizedBrandId) || normalizedBrandId <= 0)
    return c.json({ ok: false, error: 'Invalid brandId' }, 400);
  if (!c.env.DB) return c.json({ ok: false, error: 'D1 binding DB is not configured' }, 501);

  const result = await c.env.DB.prepare(`
    SELECT source_id, source_title, source_url, chunk_text
    FROM KnowledgeChunk
    WHERE brand_id = ?
      AND chunk_text LIKE ?
    ORDER BY id DESC
    LIMIT 5
  `)
    .bind(normalizedBrandId, `%${normalizedMessage}%`)
    .all();

  const chunks = result?.results || [];
  const context = chunks
    .map((item, index) => {
      const title = item.source_title || '(unknown)';
      const url = item.source_url || '';
      const body = item.chunk_text || '';
      return `【資料 ${index + 1}】\n來源：${title}\nURL：${url}\n內容：\n${body}\n`;
    })
    .join('\n');

  const prompt = `你是 Google 方案查詢與報價助理。

請嚴格根據以下官方資料回答，不可以自行編造。
如果資料沒有提到，請回答「目前官方資料未提及」。

【官方資料】
${context || '(目前沒有任何已上傳/解析的官方資料)'}

【使用者問題】
${normalizedMessage}

請用以下格式回答：
1. 建議方案
2. 差異說明
3. 報價提醒
4. 下一步 CTA
5. 官方來源`;

  let replyText = '';
  try {
    replyText = await callGemini(prompt, c.env);
  } catch (error) {
    console.error('Gemini failed:', error);
    return c.json({ ok: false, error: 'Gemini request failed', detail: String(error?.message || error) }, 502);
  }

  const sourcesMap = new Map();
  for (const item of chunks) {
    const key = item.source_id || item.source_url || item.source_title;
    if (!key) continue;
    if (sourcesMap.has(key)) continue;
    sourcesMap.set(key, { id: item.source_id, title: item.source_title, url: item.source_url });
  }

  return c.json({
    ok: true,
    reply: replyText,
    sources: Array.from(sourcesMap.values())
  });
});

app.post('/api/send-email', async (c) => {
  const payload = await c.req.json().catch(() => ({}));
  const email = payload.email || {};
  if (!email.to || !email.subject || !email.body) {
    return c.json({ ok: false, error: 'Missing email.to / email.subject / email.body' }, 400);
  }
  if (!c.env.RESEND_API_KEY) return c.json({ ok: false, error: 'RESEND_API_KEY is not set' }, 501);

  const from = c.env.RESEND_FROM_EMAIL || 'noreply@example.com';
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${c.env.RESEND_API_KEY}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      from,
      to: [email.to],
      subject: email.subject,
      html: `<pre style="font-family: Arial, sans-serif; white-space: pre-wrap; line-height: 1.6;">${escapeHtml(email.body)}</pre>`
    })
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    console.error('Resend failed', { status: res.status, from, to: email.to, data });
    return c.json({ ok: false, error: data.message || 'Resend request failed', status: res.status, detail: data }, 500);
  }
  return c.json({ ok: true, provider: 'resend', data });
});

function escapeHtml(str) {
  return String(str).replace(/[&<>'"]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[char]));
}

export default app;
