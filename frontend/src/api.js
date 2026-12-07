export function normalizeApiBase(rawBase = '') {
  return String(rawBase || '').trim().replace(/\/+$/, '');
}

const API_BASE = normalizeApiBase(import.meta.env?.VITE_API_BASE_URL || '');

export function getConfiguredApiBase(rawBase = API_BASE) {
  return normalizeApiBase(rawBase);
}

export function buildApiUrl(path, baseUrl = API_BASE) {
  const cleanBase = normalizeApiBase(baseUrl);
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return `${cleanBase}${normalizedPath}`;
}

async function buildApiError(response, fallback) {
  let message = fallback;
  let duplicateOf = null;

  try {
    const data = await response.json();
    if (data?.duplicate_of && typeof data.duplicate_of === 'object') {
      duplicateOf = data.duplicate_of;
    }
    if (typeof data?.detail === 'string' && data.detail.trim()) {
      message = data.detail;
    } else if (Array.isArray(data?.detail) && data.detail.length > 0) {
      message = data.detail.map((d) => d.msg || String(d)).join('; ');
    }
  } catch {
    try {
      const text = await response.text();
      if (text.trim()) message = text;
    } catch {
      // Ignore secondary read failure.
    }
  }

  const error = new Error(message);
  error.status = response.status;
  if (duplicateOf) {
    error.duplicateOf = duplicateOf;
  }
  return error;
}

function normalizeOptions(options) {
  return typeof options === 'boolean' ? { force: options } : options || {};
}

export function resolveFileUrl(fileUrl, baseUrl = API_BASE) {
  if (!fileUrl) return '';
  if (/^https?:\/\//i.test(fileUrl)) return fileUrl;
  return buildApiUrl(fileUrl, baseUrl);
}

export async function fetchHealth({ signal } = {}) {
  const res = await fetch(buildApiUrl('/api/health'), { signal });
  if (!res.ok) {
    throw await buildApiError(res, 'Failed to check backend health.');
  }
  return res.json();
}

export async function fetchItems({ signal } = {}) {
  const res = await fetch(buildApiUrl('/api/items'), { signal });
  if (!res.ok) {
    throw await buildApiError(res, 'Failed to load vault items.');
  }
  return res.json();
}

export async function searchItems(query, limit = 6, { signal } = {}) {
  const params = new URLSearchParams({
    q: query,
    limit: String(limit),
  });
  const res = await fetch(buildApiUrl(`/api/search?${params.toString()}`), { signal });
  if (!res.ok) {
    throw await buildApiError(res, 'Search request failed.');
  }
  return res.json();
}

export async function ingestFile(file, note = '', options = {}) {
  const { signal, force = false } = normalizeOptions(options);
  const formData = new FormData();
  formData.append('file', file);
  formData.append('note', note);
  if (force) {
    formData.append('allow_duplicate', 'true');
  }

  const res = await fetch(buildApiUrl('/api/ingest'), {
    method: 'POST',
    body: formData,
    signal,
  });
  if (!res.ok) {
    throw await buildApiError(res, 'Could not ingest file into local vault.');
  }
  return res.json();
}

export const ingestDocument = ingestFile;

export async function ingestQuickNote(
  { title = '', content = '', note = '', force: payloadForce = false },
  options = {}
) {
  const { signal, force: optionForce = false } = normalizeOptions(options);
  const allowDuplicate = Boolean(payloadForce || optionForce);

  const res = await fetch(buildApiUrl('/api/ingest/note'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      title,
      content,
      note,
      allow_duplicate: allowDuplicate,
    }),
    signal,
  });
  if (!res.ok) {
    throw await buildApiError(res, 'Could not save quick note into local vault.');
  }
  return res.json();
}

export async function deleteItem(docId) {
  const res = await fetch(buildApiUrl(`/api/items/${encodeURIComponent(docId)}`), {
    method: 'DELETE',
  });
  if (!res.ok) {
    throw await buildApiError(res, 'Failed to delete document.');
  }
  return res.json();
}
