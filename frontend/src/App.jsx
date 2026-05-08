import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Bot,
  CheckCircle2,
  Clipboard,
  ExternalLink,
  FileText,
  Loader2,
  Mail,
  Send,
  Settings,
  Sparkles
} from 'lucide-react';
import { DEFAULT_CONFIG, FORM_SECTIONS, emptyForm } from './config';
import {
  askAssistant,
  deleteKnowledgeSource,
  importKnowledgeUrl,
  listKnowledgeSources,
  sendQuoteEmail,
  uploadKnowledgeFile
} from './api';

const storageKey = 'google-sales-assistant-config-v1';

const initialMessages = [
  {
    role: 'bot',
    data: {
      title: 'Google Sales Assistant',
      summary: '請先到「設定 → 知識庫」上傳官方文件或匯入官方網址。聊天會先查知識庫 chunks，再把內容提供給 Gemini 生成回答。',
      bullets: ['支援 PDF/TXT/CSV/JSON', '支援匯入多筆官方 URL', '每次匯入會顯示 chunks 數量'],
      actions: [],
      ctas: []
    }
  }
];

function loadConfig() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    return saved
      ? {
          ...DEFAULT_CONFIG,
          ...saved,
          pm: { ...DEFAULT_CONFIG.pm, ...saved.pm },
          sources: { ...DEFAULT_CONFIG.sources, ...saved.sources }
        }
      : DEFAULT_CONFIG;
  } catch {
    return DEFAULT_CONFIG;
  }
}

function saveConfig(next) {
  localStorage.setItem(storageKey, JSON.stringify(next));
}

function normalizeAssistantReply(reply) {
  if (reply && typeof reply === 'object') {
    if (typeof reply.reply === 'string') {
      return {
        title: '官方資料回答',
        summary: '',
        bullets: [],
        reply: reply.reply,
        sources: Array.isArray(reply.sources) ? reply.sources : [],
        actions: [],
        ctas: []
      };
    }
    if (typeof reply.title === 'string') return reply;
  }
  return {
    title: '回覆',
    summary: String(reply || ''),
    bullets: [],
    actions: [],
    ctas: []
  };
}

function escapeHtml(str) {
  return String(str).replace(/[&<>'"]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[char]));
}

function buildEmail(config, form) {
  const subject = `[報價需求] ${form.customerCompany || '未填公司'} - ${form.subscription || '方案未填'}`;
  const body = `PM ${config.pm?.name || ''} 你好，

以下為客戶報價需求資訊（由 Sales Assistant 彙整）：

【銷售資料】
- 公司：${form.salesCompany || '-'}
- 姓名：${form.salesName || '-'}
- Email：${form.salesEmail || '-'}

【客戶資料】
- 公司：${form.customerCompany || '-'}
- 統編：${form.taxId || '-'}
- 國家：${form.country || '-'}
- 地址：${form.address || '-'}
- 員工數：${form.employeeCount || '-'}
- 產業：${form.industry || '-'}

【聯絡窗口】
- 姓名：${form.contactName || '-'}
- 部門：${form.contactDepartment || '-'}
- 職稱：${form.contactTitle || '-'}
- Email：${form.contactEmail || '-'}
- 電話：${form.contactPhone || '-'}
- 手機：${form.contactMobile || '-'}

【訂閱/使用情境】
- 訂閱方案：${form.subscription || '-'}
- 網域：${form.domain || '-'}
- 管理帳號：${form.adminAccount || '-'}
- 備援 Email：${form.backupEmail || '-'}
- 使用情境：${form.useCase || '-'}
- GCP 月使用金額（USD）：${form.gcpUsageUsd || '-'}

【官方來源】
- Gemini：${config.sources?.geminiEnterprise || '-'}
- Workspace：${config.sources?.workspaceCompare || '-'}
- GCP：${config.sources?.gcpCompare || '-'}
`;

  return { to: config.pm?.email || config.DEFAULT_PM_EMAIL || '', subject, body };
}

export default function App() {
  const [config, setConfig] = useState(loadConfig);
  const [messages, setMessages] = useState(initialMessages);
  const [input, setInput] = useState('');
  const [isAsking, setIsAsking] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const [form, setForm] = useState(emptyForm);
  const [emailPreview, setEmailPreview] = useState(null);
  const [sendingEmail, setSendingEmail] = useState(false);
  const chatEndRef = useRef(null);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isAsking]);

  function updateConfig(next) {
    setConfig(next);
    saveConfig(next);
  }

  async function handleAsk(raw) {
    const text = (raw || input).trim();
    if (!text) return;
    setInput('');
    setMessages((prev) => [...prev, { role: 'user', text }]);
    setIsAsking(true);
    try {
      const reply = await askAssistant(text, config);
      const normalized = normalizeAssistantReply(reply);
      setMessages((prev) => [...prev, { role: 'bot', data: normalized }]);
    } catch (error) {
      setMessages((prev) => [
        ...prev,
        {
          role: 'bot',
          data: {
            title: '系統錯誤',
            summary: '',
            bullets: [],
            reply: `目前無法取得回答：${error.message}`,
            sources: [],
            actions: [],
            ctas: []
          }
        }
      ]);
    } finally {
      setIsAsking(false);
    }
  }

  function validateForm() {
    const required = FORM_SECTIONS.flatMap((section) => section.fields.filter((field) => field.required));
    const missing = required.filter((field) => !String(form[field.name] || '').trim());
    if (missing.length) {
      alert(`請填寫必填欄位：${missing.map((field) => field.label).join('、')}`);
      return false;
    }
    return true;
  }

  function handleGenerateEmail() {
    if (!validateForm()) return;
    setEmailPreview(buildEmail(config, form));
  }

  async function handleSendEmail() {
    if (!emailPreview) return;
    setSendingEmail(true);
    try {
      await sendQuoteEmail({ email: emailPreview, form, config });
      alert('已送出 Email');
      setEmailPreview(null);
    } catch (error) {
      const fallback = confirm(`${error.message}\n\nEmail API 失敗，要複製內容到剪貼簿嗎？`);
      if (fallback) {
        navigator.clipboard?.writeText(`Subject: ${emailPreview.subject}\n\n${emailPreview.body}`);
      }
    } finally {
      setSendingEmail(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-blue-600 text-white shadow-sm">
              <Sparkles size={20} />
            </div>
            <div>
              <div className="text-base font-semibold text-slate-900">Google Sales Assistant</div>
              <div className="text-xs text-slate-500">brandId: {config.brandId ?? 1}（設定 → 知識庫）</div>
            </div>
          </div>
          <button
            onClick={() => setSettingsOpen(true)}
            className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50"
          >
            <Settings size={16} />
            設定
          </button>
        </div>
      </header>

      <main className="mx-auto grid max-w-7xl gap-5 px-5 py-6 lg:grid-cols-2">
        <section className="rounded-[2rem] bg-white p-6 shadow-soft">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-2xl font-semibold text-slate-900">聊天</h2>
            <div className="text-xs text-slate-500">根據知識庫 chunks 回答</div>
          </div>

          <div className="h-[520px] overflow-y-auto rounded-3xl border border-slate-100 bg-slate-50 p-4">
            {messages.map((m, idx) =>
              m.role === 'user' ? (
                <div key={idx} className="mb-4 flex justify-end">
                  <div className="max-w-[95%] rounded-3xl bg-blue-600 px-4 py-3 text-sm text-white">{m.text}</div>
                </div>
              ) : (
                <BotMessage key={idx} data={m.data} />
              )
            )}
            {isAsking && (
              <div className="mb-4 flex justify-start">
                <div className="inline-flex items-center gap-2 rounded-3xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-700">
                  <Loader2 className="animate-spin" size={16} />
                  產生回答中...
                </div>
              </div>
            )}
            <div ref={chatEndRef} />
          </div>

          <div className="mt-4 flex items-center gap-3">
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => (e.key === 'Enter' ? handleAsk() : null)}
              placeholder="輸入問題（例如：Gemini Enterprise 與 Business 差異？）"
              className="w-full rounded-full border border-slate-200 bg-white px-5 py-3 text-sm outline-none focus:border-blue-400 focus:ring-4 focus:ring-blue-50"
            />
            <button
              onClick={() => handleAsk()}
              className="inline-flex items-center gap-2 rounded-full bg-blue-600 px-5 py-3 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60"
              disabled={!input.trim() || isAsking}
            >
              <Send size={16} />
              送出
            </button>
          </div>

          <div className="mt-4 rounded-3xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700">
            <div className="font-semibold">提示</div>
            <div className="mt-1">若沒有匯入任何官方來源，AI 會回覆「目前官方資料未提及」。請先到「設定 → 知識庫」匯入資料。</div>
          </div>
        </section>

        <section className="space-y-5">
          <div className="rounded-[2rem] bg-white p-6 shadow-soft">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-2xl font-semibold text-slate-900">報價 Email</h2>
              <div className="text-xs text-slate-500">輸入欄位後產生草稿</div>
            </div>
            <QuoteForm form={form} setForm={setForm} onSubmit={handleGenerateEmail} />
          </div>

          {emailPreview && (
            <div className="rounded-[2rem] bg-white p-6 shadow-soft">
              <div className="mb-4 inline-flex items-center gap-2 rounded-full bg-purple-50 px-3 py-1 text-sm font-medium text-purple-700">
                <Mail size={16} />
                Email 預覽
              </div>
              <div className="space-y-3">
                <div className="text-sm">
                  <span className="font-semibold">To：</span>
                  {emailPreview.to || '-'}
                </div>
                <div className="text-sm">
                  <span className="font-semibold">Subject：</span>
                  {emailPreview.subject}
                </div>
                <pre className="rounded-3xl border border-slate-200 bg-slate-50 p-4 text-xs leading-5 text-slate-700 whitespace-pre-wrap">
                  {emailPreview.body}
                </pre>
              </div>
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                <button
                  onClick={() => navigator.clipboard?.writeText(`Subject: ${emailPreview.subject}\n\n${emailPreview.body}`)}
                  className="inline-flex items-center gap-2 rounded-full border border-slate-200 px-5 py-3 text-sm font-medium"
                >
                  <Clipboard size={16} />
                  複製
                </button>
                <button
                  onClick={handleSendEmail}
                  className="inline-flex items-center gap-2 rounded-full bg-slate-900 px-6 py-3 text-sm font-medium text-white hover:bg-slate-700 disabled:opacity-60"
                  disabled={sendingEmail}
                >
                  <ArrowRight size={16} />
                  {sendingEmail ? '送出中...' : '送出 Email'}
                </button>
              </div>
            </div>
          )}
        </section>
      </main>

      {settingsOpen && <SettingsPanel config={config} setConfig={updateConfig} onClose={() => setSettingsOpen(false)} />}
    </div>
  );
}

function BotMessage({ data }) {
  return (
    <div className="mb-4 flex justify-start">
      <div className="max-w-[95%] rounded-3xl border border-slate-100 bg-white p-4 shadow-sm">
        <div className="mb-2 flex items-center gap-2 font-semibold text-slate-900">
          <Bot size={16} />
          {data.title}
        </div>
        {data.reply ? (
          <pre className="whitespace-pre-wrap text-sm leading-6 text-slate-700">{data.reply}</pre>
        ) : (
          <>
            <p className="text-sm leading-6 text-slate-600">{data.summary}</p>
            {!!(data.bullets && data.bullets.length) && (
              <ul className="mt-3 space-y-2 text-sm text-slate-700">
                {(data.bullets || []).map((item, i) => (
                  <li key={i} className="flex gap-2">
                    <CheckCircle2 className="mt-0.5 text-emerald-600" size={16} />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}

        {!!(data.sources && data.sources.length) && (
          <div className="mt-4 rounded-2xl bg-slate-50 p-3 text-sm">
            <div className="mb-2 font-semibold text-slate-800">官方來源</div>
            <div className="space-y-1">
              {data.sources.map((s, i) => (
                <a
                  key={`${s.url || ''}-${i}`}
                  href={s.url}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center gap-1 text-blue-700 hover:underline"
                >
                  <FileText size={14} />
                  <span className="truncate">{s.title || s.url || 'source'}</span>
                  <ExternalLink size={12} />
                </a>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function QuoteForm({ form, setForm, onSubmit }) {
  const [openIds, setOpenIds] = useState(() => new Set([0]));
  const update = (key, value) => setForm((prev) => ({ ...prev, [key]: value }));

  const progress = useMemo(() => {
    const all = FORM_SECTIONS.flatMap((s) => s.fields);
    const filled = all.filter((f) => String(form[f.name] || '').trim()).length;
    return Math.round((filled / all.length) * 100);
  }, [form]);

  return (
    <div>
      <div className="mb-4 flex items-center justify-between rounded-3xl bg-slate-50 p-4 text-sm">
        <div>
          <div className="font-semibold text-slate-900">填寫進度</div>
          <div className="text-xs text-slate-500">{progress}%</div>
        </div>
        <button onClick={onSubmit} className="rounded-full bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700">
          產生 Email
        </button>
      </div>

      <div className="space-y-3">
        {FORM_SECTIONS.map((section, idx) => {
          const open = openIds.has(idx);
          return (
            <div key={section.title} className="overflow-hidden rounded-3xl border border-slate-200">
              <button
                className="flex w-full items-center justify-between bg-white px-5 py-4 text-left"
                onClick={() =>
                  setOpenIds((prev) => {
                    const next = new Set(prev);
                    if (next.has(idx)) next.delete(idx);
                    else next.add(idx);
                    return next;
                  })
                }
                type="button"
              >
                <div>
                  <div className="font-semibold text-slate-900">{section.title}</div>
                  <div className="mt-1 text-xs text-slate-500">{section.description}</div>
                </div>
                <div className="text-xs text-slate-500">{open ? '收合' : '展開'}</div>
              </button>

              {open && (
                <div className="grid gap-4 border-t border-slate-100 bg-slate-50 p-5 md:grid-cols-2">
                  {section.fields.map((field) => (
                    <label key={field.name} className="block">
                      <span className="mb-1 block text-sm font-medium text-slate-700">
                        {field.label}
                        {field.required && <span className="text-red-500"> *</span>}
                      </span>
                      <input
                        type={field.type || 'text'}
                        value={form[field.name] || ''}
                        onChange={(e) => update(field.name, e.target.value)}
                        placeholder={field.placeholder}
                        className="w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 outline-none focus:border-blue-400 focus:ring-4 focus:ring-blue-50"
                      />
                    </label>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function SettingsPanel({ config, setConfig, onClose }) {
  const [draft, setDraft] = useState(config);
  const [tab, setTab] = useState('pm');

  const [knowledgeSources, setKnowledgeSources] = useState([]);
  const [knowledgeLoading, setKnowledgeLoading] = useState(false);
  const [knowledgeError, setKnowledgeError] = useState('');
  const [ingestStatus, setIngestStatus] = useState(null);

  const [fileSourceUrl, setFileSourceUrl] = useState('');
  const [urlEntries, setUrlEntries] = useState([{ url: '', title: '' }]);
  const [isUploading, setIsUploading] = useState(false);
  const [isImporting, setIsImporting] = useState(false);

  function save() {
    setConfig(draft);
    onClose();
  }

  const setNested = (group, key, value) =>
    setDraft((prev) => ({ ...prev, [group]: { ...prev[group], [key]: value } }));

  async function refreshKnowledgeSources(brandId) {
    setKnowledgeError('');
    setKnowledgeLoading(true);
    try {
      const data = await listKnowledgeSources(brandId);
      setKnowledgeSources(data.sources || []);
    } catch (error) {
      setKnowledgeError(error.message || 'Failed to load sources');
    } finally {
      setKnowledgeLoading(false);
    }
  }

  useEffect(() => {
    if (tab !== 'knowledge') return;
    const brandId = Number(draft.brandId ?? 1);
    if (!Number.isFinite(brandId) || brandId <= 0) return;
    refreshKnowledgeSources(brandId);
  }, [tab, draft.brandId]);

  async function handleUploadFile(file) {
    const brandId = Number(draft.brandId ?? 1);
    if (!file) return;
    setIngestStatus(null);
    setKnowledgeError('');
    setIsUploading(true);
    try {
      const result = await uploadKnowledgeFile({ file, brandId, sourceUrl: fileSourceUrl });
      setIngestStatus({ type: 'file', name: file.name, chunks: result.chunks || 0 });
      await refreshKnowledgeSources(brandId);
    } catch (error) {
      setKnowledgeError(error.message || 'Upload failed');
    } finally {
      setIsUploading(false);
    }
  }

  async function handleImportUrls() {
    const brandId = Number(draft.brandId ?? 1);
    const items = urlEntries
      .map((x) => ({ url: String(x.url || '').trim(), title: String(x.title || '').trim() }))
      .filter((x) => x.url);
    if (!items.length) return;

    setIngestStatus(null);
    setKnowledgeError('');
    setIsImporting(true);
    let totalChunks = 0;
    try {
      for (const item of items) {
        const result = await importKnowledgeUrl({ brandId, url: item.url, title: item.title });
        totalChunks += Number(result.chunks || 0);
      }
      setIngestStatus({ type: 'url', name: `${items.length} URLs`, chunks: totalChunks });
      setUrlEntries([{ url: '', title: '' }]);
      await refreshKnowledgeSources(brandId);
    } catch (error) {
      setKnowledgeError(error.message || 'Import failed');
    } finally {
      setIsImporting(false);
    }
  }

  async function handleDeleteSource(id) {
    const brandId = Number(draft.brandId ?? 1);
    setKnowledgeError('');
    try {
      await deleteKnowledgeSource(id);
      await refreshKnowledgeSources(brandId);
    } catch (error) {
      setKnowledgeError(error.message || 'Delete failed');
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 p-4 backdrop-blur-sm">
      <div className="ml-auto h-full max-w-xl overflow-y-auto rounded-[2rem] bg-white p-6 shadow-2xl">
        <div className="mb-5 flex items-center justify-between">
          <h2 className="text-2xl font-semibold">設定</h2>
          <button onClick={onClose} className="rounded-full border px-3 py-1">
            關閉
          </button>
        </div>

        <div className="mb-5 flex flex-wrap gap-2">
          {[
            ['pm', 'PM'],
            ['sources', '連結來源'],
            ['knowledge', '知識庫'],
            ['tips', '提示']
          ].map(([id, label]) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              className={`rounded-full px-4 py-2 text-sm ${tab === id ? 'bg-blue-600 text-white' : 'bg-slate-100'}`}
            >
              {label}
            </button>
          ))}
        </div>

        {tab === 'pm' && (
          <div className="space-y-4">
            {['name', 'email', 'department'].map((key) => (
              <label key={key} className="block">
                <span className="mb-1 block text-sm font-medium">{key}</span>
                <input
                  value={draft.pm?.[key] || ''}
                  onChange={(e) => setNested('pm', key, e.target.value)}
                  className="w-full rounded-2xl border px-4 py-3"
                />
              </label>
            ))}
          </div>
        )}

        {tab === 'sources' && (
          <div className="space-y-4">
            {Object.keys(draft.sources || {}).map((key) => (
              <label key={key} className="block">
                <span className="mb-1 block text-sm font-medium">{key}</span>
                <input
                  value={draft.sources[key]}
                  onChange={(e) => setNested('sources', key, e.target.value)}
                  className="w-full rounded-2xl border px-4 py-3"
                />
              </label>
            ))}
          </div>
        )}

        {tab === 'knowledge' && (
          <div className="space-y-5">
            <div className="rounded-3xl border border-slate-200 bg-slate-50 p-4">
              <div className="text-sm font-semibold text-slate-900">知識庫（官方資料 ingestion）</div>
              <p className="mt-1 text-xs leading-5 text-slate-600">上傳文件或匯入網址後，會解析文字、切 chunks、存入 D1。聊天會先查 chunks 再問 Gemini。</p>
            </div>

            <div className="rounded-3xl border border-slate-200 p-4">
              <div className="mb-2 text-sm font-semibold">brandId</div>
              <input
                value={draft.brandId ?? 1}
                onChange={(e) => setDraft((prev) => ({ ...prev, brandId: Number(e.target.value || 1) }))}
                className="w-full rounded-2xl border px-4 py-3"
              />
              <div className="mt-1 text-xs text-slate-500">同一個 brandId 共用一組知識庫來源。</div>
            </div>

            <div className="rounded-3xl border border-slate-200 p-4">
              <div className="mb-3 flex items-center justify-between">
                <div className="text-sm font-semibold">上傳官方文件</div>
                <div className="text-xs text-slate-500">PDF / TXT / CSV / JSON</div>
              </div>
              <label className="block">
                <span className="mb-1 block text-sm font-medium">sourceUrl（選填）</span>
                <input
                  value={fileSourceUrl}
                  onChange={(e) => setFileSourceUrl(e.target.value)}
                  placeholder="https://...（官方來源網址）"
                  className="w-full rounded-2xl border px-4 py-3"
                />
              </label>
              <div className="mt-3 flex items-center gap-3">
                <input
                  type="file"
                  accept=".pdf,.txt,.csv,.json,application/pdf,text/plain,text/csv,application/json"
                  onChange={(e) => handleUploadFile(e.target.files?.[0])}
                  className="block w-full text-sm"
                  disabled={isUploading}
                />
                {isUploading && <div className="text-sm text-slate-500">上傳解析中...</div>}
              </div>
            </div>

            <div className="rounded-3xl border border-slate-200 p-4">
              <div className="mb-3 flex items-center justify-between">
                <div className="text-sm font-semibold">匯入官方網址</div>
                <button
                  onClick={() => setUrlEntries((prev) => [...prev, { url: '', title: '' }])}
                  className="rounded-full border border-slate-200 px-3 py-1 text-xs"
                >
                  新增一筆 URL
                </button>
              </div>
              <div className="space-y-3">
                {urlEntries.map((item, idx) => (
                  <div key={idx} className="grid gap-2 rounded-2xl bg-slate-50 p-3">
                    <input
                      value={item.url}
                      onChange={(e) => setUrlEntries((prev) => prev.map((x, i) => (i === idx ? { ...x, url: e.target.value } : x)))}
                      placeholder="https://...（官方頁面 URL）"
                      className="w-full rounded-2xl border bg-white px-4 py-3 text-sm"
                      disabled={isImporting}
                    />
                    <div className="flex items-center gap-2">
                      <input
                        value={item.title}
                        onChange={(e) => setUrlEntries((prev) => prev.map((x, i) => (i === idx ? { ...x, title: e.target.value } : x)))}
                        placeholder="title（選填）"
                        className="w-full rounded-2xl border bg-white px-4 py-3 text-sm"
                        disabled={isImporting}
                      />
                      <button
                        onClick={() => setUrlEntries((prev) => prev.filter((_, i) => i !== idx))}
                        className="rounded-full border border-slate-200 px-4 py-2 text-xs"
                        disabled={isImporting || urlEntries.length <= 1}
                      >
                        移除
                      </button>
                    </div>
                  </div>
                ))}
              </div>
              <div className="mt-3 flex items-center gap-3">
                <button
                  onClick={handleImportUrls}
                  className="rounded-full bg-slate-900 px-5 py-2 text-sm font-medium text-white disabled:opacity-60"
                  disabled={isImporting}
                >
                  {isImporting ? '匯入中...' : '匯入全部'}
                </button>
                <div className="text-xs text-slate-500">每次匯入後會顯示 chunks 數量。</div>
              </div>
            </div>

            {ingestStatus && (
              <div className="rounded-3xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
                已完成匯入：{ingestStatus.name}（chunks：{ingestStatus.chunks}）
              </div>
            )}
            {!!knowledgeError && (
              <div className="rounded-3xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900">錯誤：{knowledgeError}</div>
            )}

            <div className="rounded-3xl border border-slate-200 p-4">
              <div className="mb-3 flex items-center justify-between">
                <div className="text-sm font-semibold">已匯入來源列表</div>
                <button
                  onClick={() => refreshKnowledgeSources(Number(draft.brandId ?? 1))}
                  className="rounded-full border border-slate-200 px-3 py-1 text-xs"
                  disabled={knowledgeLoading}
                >
                  重新整理
                </button>
              </div>
              {knowledgeLoading ? (
                <div className="text-sm text-slate-500">載入中...</div>
              ) : (
                <div className="space-y-2">
                  {(!knowledgeSources || knowledgeSources.length === 0) && (
                    <div className="rounded-2xl bg-slate-50 p-3 text-sm text-slate-600">目前沒有任何已匯入來源。請先上傳文件或匯入網址。</div>
                  )}
                  {(knowledgeSources || []).map((s) => (
                    <div key={s.id} className="rounded-2xl border border-slate-200 p-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs">{s.type}</span>
                            <span className="truncate">{s.title || s.url || '(untitled)'}</span>
                          </div>
                          {s.url && (
                            <a href={s.url} target="_blank" rel="noreferrer" className="mt-1 block truncate text-xs text-blue-700 hover:underline">
                              {s.url} <ExternalLink size={12} className="inline" />
                            </a>
                          )}
                          <div className="mt-2 text-xs text-slate-500">chunks：{s.chunk_count || 0}　|　建立時間：{s.created_at || '-'}</div>
                        </div>
                        <button onClick={() => handleDeleteSource(s.id)} className="rounded-full border border-slate-200 px-3 py-1 text-xs">
                          刪除
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {tab === 'tips' && (
          <div className="space-y-4">
            {(draft.tips || []).map((tip, i) => (
              <textarea
                key={i}
                value={tip}
                onChange={(e) => setDraft((prev) => ({ ...prev, tips: prev.tips.map((x, idx) => (idx === i ? e.target.value : x)) }))}
                className="w-full rounded-2xl border px-4 py-3"
              />
            ))}
            <button onClick={() => setDraft((prev) => ({ ...prev, tips: [...(prev.tips || []), '新增提示'] }))} className="rounded-full border px-4 py-2">
              新增提示
            </button>
          </div>
        )}

        <button onClick={save} className="mt-6 w-full rounded-full bg-slate-900 px-5 py-3 font-medium text-white">
          儲存設定
        </button>
      </div>
    </div>
  );
}

