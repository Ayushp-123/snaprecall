const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');

async function parseErrorMessage(response, fallback) {
  try {
    const data = await response.json();
    if (typeof data?.detail === 'string' && data.detail.trim()) {
      return data.detail;
    }
    if (Array.isArray(data?.detail) && data.detail.length > 0) {
      return data.detail.map((d) => d.msg || String(d)).join('; ');
    }
  } catch {
    // Fall back to plain text if response is not JSON.
  }
  try {
    const text = await response.text();
    if (text.trim()) return text;
  } catch {
    // Ignore read error.
  }
  return fallback;
}

export function resolveFileUrl(fileUrl) {
  if (!fileUrl) return '';
  if (/^https?:\/\//i.test(fileUrl)) return fileUrl;
  return `${API_BASE}${fileUrl.startsWith('/') ? '' : '/'}${fileUrl}`;
}

export async function fetchHealth({ signal } = {}) {
  const res = await fetch(`${API_BASE}/api/health`, { signal });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, 'Failed to check backend health.'));
  }
  return res.json();
}

export async function fetchItems({ signal } = {}) {
  const res = await fetch(`${API_BASE}/api/items`, { signal });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, 'Failed to load vault items.'));
  }
  return res.json();
}

export async function searchItems(query, limit = 6, { signal } = {}) {
  const params = new URLSearchParams({
    q: query,
    limit: String(limit),
  });
  const res = await fetch(`${API_BASE}/api/search?${params.toString()}`, { signal });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, 'Search request failed.'));
  }
  return res.json();
}

export async function ingestDocument(file, note = '', { signal } = {}) {
  const formData = new FormData();
  formData.append('file', file);
  formData.append('note', note);

  const res = await fetch(`${API_BASE}/api/ingest`, {
    method: 'POST',
    body: formData,
    signal,
  });
  if (!res.ok) {
    throw new Error(
      await parseErrorMessage(res, 'Could not ingest file into local vault.')
    );
  }
  return res.json();
}

export async function ingestQuickNote(
  { title = '', content = '', note = '' },
  { signal } = {}
) {
  const res = await fetch(`${API_BASE}/api/ingest/note`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      title,
      content,
      note,
    }),
    signal,
  });
  if (!res.ok) {
    throw new Error(
      await parseErrorMessage(res, 'Could not save quick note into local vault.')
    );
  }
  return res.json();
}

export async function deleteItem(docId) {
  const res = await fetch(`${API_BASE}/api/items/${encodeURIComponent(docId)}`, {
    method: 'DELETE',
  });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, 'Failed to delete document.'));
  }
  return res.json();
}
