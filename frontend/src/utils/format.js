export function formatTimestamp(isoString) {
  if (!isoString) return 'Unknown date';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function formatBytes(bytes) {
  if (typeof bytes !== 'number' || Number.isNaN(bytes) || bytes < 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(kb >= 100 ? 0 : 1)} KB`;
  return `${(kb / 1024).toFixed(1)} MB`;
}

export function getExtensionLabel(item) {
  const name = item?.filename || '';
  const dot = name.lastIndexOf('.');
  if (dot !== -1 && dot < name.length - 1) {
    return name.slice(dot + 1).toUpperCase();
  }
  if (item?.file_type === 'image') return 'IMG';
  if (item?.file_type === 'pdf') return 'PDF';
  return 'NOTE';
}

export function getTypeLabel(fileType) {
  if (fileType === 'image') return 'Screenshot';
  if (fileType === 'pdf') return 'PDF Document';
  return 'Text Note';
}

export function deriveHighlightTerms(matchedTerms = [], query = '') {
  const raw = [...(matchedTerms || [])];
  if (query && typeof query === 'string') {
    const queryTokens = query.toLowerCase().match(/[\p{L}\p{N}_]+/gu) || [];
    for (const tok of queryTokens) {
      if (tok.length >= 2) raw.push(tok);
    }
  }
  return Array.from(
    new Set(raw.map((t) => String(t || '').trim()).filter(Boolean))
  ).sort((a, b) => b.length - a.length);
}

export function splitHighlightedSegments(text, terms = []) {
  if (!text) return [];
  const validTerms = (terms || []).filter((t) => t && t.length > 0);
  if (validTerms.length === 0) {
    return [{ text, matched: false }];
  }

  const escaped = validTerms.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const regex = new RegExp(`(${escaped.join('|')})`, 'gi');
  const parts = text.split(regex);
  const lowerSet = new Set(validTerms.map((t) => t.toLowerCase()));

  return parts
    .filter((part) => part.length > 0)
    .map((part) => ({
      text: part,
      matched: lowerSet.has(part.toLowerCase()),
    }));
}

export function buildClipboardImageFilename(
  mimeType = 'image/png',
  date = new Date()
) {
  const pad = (value) => String(value).padStart(2, '0');
  const yyyy = date.getFullYear();
  const mm = pad(date.getMonth() + 1);
  const dd = pad(date.getDate());
  const hh = pad(date.getHours());
  const min = pad(date.getMinutes());
  const lower = String(mimeType || '').toLowerCase();
  const ext =
    lower.includes('jpeg') || lower.includes('jpg')
      ? 'jpg'
      : lower.includes('webp')
        ? 'webp'
        : 'png';
  return `clipboard-${yyyy}-${mm}-${dd}-${hh}${min}.${ext}`;
}
