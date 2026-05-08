const API_BASE = import.meta.env.VITE_API_BASE_URL || '';

async function apiFetch(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, options);
  const data = await res.json().catch(() => ({}));

  if (!res.ok || data?.ok === false) {
    const message = data?.error || data?.message || `HTTP ${res.status}`;
    const error = new Error(message);
    error.detail = data;
    throw error;
  }

  return data;
}

export async function askAssistant(message, config) {
  return apiFetch('/api/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message, brandId: config?.brandId ?? 1, config })
  });
}

export async function uploadKnowledgeFile({ file, brandId, sourceUrl = '' }) {
  const formData = new FormData();
  formData.append('file', file);
  formData.append('brandId', String(brandId));
  if (sourceUrl) formData.append('sourceUrl', String(sourceUrl));

  return apiFetch('/api/files/upload', {
    method: 'POST',
    body: formData
  });
}

export async function importKnowledgeUrl({ brandId, url, title = '' }) {
  return apiFetch('/api/files/import-url', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ brandId, url, title })
  });
}

export async function listKnowledgeSources(brandId) {
  const q = new URLSearchParams({ brandId: String(brandId) });
  return apiFetch(`/api/knowledge/sources?${q.toString()}`);
}

export async function deleteKnowledgeSource(id) {
  return apiFetch(`/api/knowledge/sources/${id}`, { method: 'DELETE' });
}

export async function sendQuoteEmail(payload) {
  const res = await fetch(`${API_BASE}/api/send-email`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || 'Email send failed');
  }
  return res.json();
}

