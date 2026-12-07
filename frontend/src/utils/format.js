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

export function detectCaptureKind(file) {
  const name = (file?.name || '').toLowerCase();
  if (/\.(png|jpe?g|webp)$/.test(name)) return 'image';
  if (/\.pdf$/.test(name)) return 'pdf';
  return 'note';
}

export function appendFilesToQueue(
  existingQueue = [],
  incomingFiles = [],
  {
    fromClipboard = false,
    createId = () =>
      typeof globalThis.crypto?.randomUUID === 'function'
        ? globalThis.crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
    createPreviewUrl = (file) =>
      typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function'
        ? URL.createObjectURL(file)
        : '',
  } = {}
) {
  const next = [...existingQueue];
  for (const file of incomingFiles || []) {
    if (!file) continue;
    const isDuplicateEntry =
      !fromClipboard &&
      next.some(
        (entry) =>
          !entry.fromClipboard &&
          entry.file?.name === file.name &&
          entry.file?.size === file.size &&
          entry.file?.lastModified === file.lastModified
      );
    if (isDuplicateEntry) continue;

    const previewUrl =
      detectCaptureKind(file) === 'image' ? createPreviewUrl(file) : '';
    next.push({
      id: createId(),
      file,
      fromClipboard,
      previewUrl,
      status: 'ready',
      error: '',
      duplicateOf: null,
    });
  }
  return next;
}

export function formatBatchSummary({
  total = 0,
  indexed = 0,
  duplicates = 0,
  errors = 0,
} = {}) {
  const noun = total === 1 ? 'item' : 'items';
  const details = [];
  if (duplicates > 0) {
    details.push(
      `${duplicates} ${duplicates === 1 ? 'duplicate' : 'duplicates'} skipped`
    );
  }
  if (errors > 0) {
    details.push(`${errors} failed`);
  }
  const suffix = details.length > 0 ? ` (${details.join(', ')})` : '';
  return `Indexed ${indexed} of ${total} ${noun}${suffix}`;
}

export const CONTEXT_TAGS = ['Error', 'Receipt', 'Snippet', 'Link/Note'];

function parseContextSegments(note = '') {
  return String(note || '')
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean);
}

export function hasContextTag(note = '', tag = '') {
  const target = String(tag || '').trim().toLowerCase();
  if (!target) return false;
  return parseContextSegments(note).some((part) => part.toLowerCase() === target);
}

export function toggleContextTag(note = '', tag = '') {
  const cleanTag = String(tag || '').trim();
  if (!cleanTag) return String(note || '');
  const targetLower = cleanTag.toLowerCase();
  const segments = parseContextSegments(note);

  if (segments.some((part) => part.toLowerCase() === targetLower)) {
    return segments
      .filter((part) => part.toLowerCase() !== targetLower)
      .join(', ');
  }

  return [...segments, cleanTag].join(', ');
}

const STOP_QUERY_WORDS = new Set([
  'about',
  'after',
  'again',
  'because',
  'before',
  'below',
  'between',
  'clipboard',
  'context',
  'could',
  'default',
  'document',
  'error_code',
  'every',
  'file',
  'files',
  'first',
  'found',
  'from',
  'have',
  'here',
  'http',
  'https',
  'image',
  'images',
  'index',
  'indexed',
  'into',
  'item',
  'items',
  'just',
  'line',
  'link',
  'local',
  'localhost',
  'more',
  'none',
  'note',
  'notes',
  'null',
  'other',
  'page',
  'pages',
  'paste',
  'photo',
  'please',
  'preview',
  'screen',
  'screenshot',
  'screenshots',
  'search',
  'selected',
  'should',
  'snippet',
  'some',
  'status',
  'text',
  'that',
  'their',
  'there',
  'these',
  'this',
  'those',
  'through',
  'title',
  'true',
  'false',
  'undefined',
  'untitled',
  'using',
  'vault',
  'very',
  'what',
  'when',
  'where',
  'which',
  'while',
  'with',
  'would',
  'your',
]);

function extractCandidateTokens(text = '') {
  return String(text || '')
    .split(/[^A-Za-z0-9_+-]+/)
    .map((tok) => tok.trim().replace(/^[_+-]+|[_+-]+$/g, ''))
    .filter((tok) => {
      if (tok.length < 4 || tok.length > 16) return false;
      if (/^\d+$/.test(tok)) return false;
      if (/^[0-9a-f]{7,}$/i.test(tok) && /\d/.test(tok)) return false;
      if (!/[A-Za-z]/.test(tok)) return false;
      return !STOP_QUERY_WORDS.has(tok.toLowerCase());
    });
}

function collectItemTerms(item) {
  const seen = new Set();
  const ordered = [];

  const pushUnique = (tok) => {
    const lower = tok.toLowerCase();
    if (seen.has(lower)) return;
    seen.add(lower);
    ordered.push(tok);
  };

  for (const tok of extractCandidateTokens(item?.note || '')) {
    pushUnique(tok);
  }
  const stem = String(item?.filename || '')
    .replace(/\.[A-Za-z0-9]{1,5}$/, '')
    .replace(/[_-]+/g, ' ');
  for (const tok of extractCandidateTokens(stem)) {
    pushUnique(tok);
  }
  for (const tok of extractCandidateTokens(item?.preview || '')) {
    pushUnique(tok);
  }

  return ordered;
}

export function deriveQuickQueries(items = [], limit = 4) {
  if (!Array.isArray(items) || items.length === 0 || limit <= 0) {
    return [];
  }

  const perItemBuckets = items.map(collectItemTerms).filter((b) => b.length > 0);
  if (perItemBuckets.length === 0) return [];

  const seenGlobal = new Set();
  const candidates = [];
  const cursors = new Array(perItemBuckets.length).fill(0);

  // Round-robin across distinct vault items so chips span varied records first
  let progressed = true;
  while (candidates.length < limit && progressed) {
    progressed = false;
    for (let i = 0; i < perItemBuckets.length && candidates.length < limit; i += 1) {
      const bucket = perItemBuckets[i];
      while (cursors[i] < bucket.length) {
        const tok = bucket[cursors[i]++];
        const lower = tok.toLowerCase();
        if (!seenGlobal.has(lower)) {
          seenGlobal.add(lower);
          candidates.push(tok);
          progressed = true;
          break;
        }
      }
    }
  }

  return candidates.slice(0, limit);
}

export const RECENT_ACCESSED_STORAGE_KEY = 'snaprecall_recent_accessed_v1';
export const VIEW_MODE_STORAGE_KEY = 'snaprecall_library_view_v1';
export const SORT_STORAGE_KEY = 'snaprecall_library_sort_v1';
export const LIBRARY_SORT_OPTIONS = ['newest', 'oldest', 'name'];
export const MAX_RECENT_ACCESSED = 12;

export function loadRecentAccessedIds(storage = globalThis?.localStorage) {
  try {
    if (!storage || typeof storage.getItem !== 'function') return [];
    const raw = storage.getItem(RECENT_ACCESSED_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((id) => typeof id === 'string' && id.trim().length > 0);
  } catch {
    return [];
  }
}

export function saveRecentAccessedIds(ids = [], storage = globalThis?.localStorage) {
  try {
    if (!storage || typeof storage.setItem !== 'function') return;
    const clean = [];
    const seen = new Set();
    for (const id of ids || []) {
      if (typeof id === 'string' && id.trim() && !seen.has(id)) {
        seen.add(id);
        clean.push(id);
        if (clean.length >= MAX_RECENT_ACCESSED) break;
      }
    }
    storage.setItem(RECENT_ACCESSED_STORAGE_KEY, JSON.stringify(clean));
  } catch {
    // Ignore storage quota or private browsing errors.
  }
}

export function recordRecentAccessedId(
  ids = [],
  docId,
  maxItems = MAX_RECENT_ACCESSED
) {
  if (!docId || typeof docId !== 'string') return Array.isArray(ids) ? [...ids] : [];
  const filtered = (Array.isArray(ids) ? ids : []).filter((id) => id !== docId);
  return [docId, ...filtered].slice(0, maxItems);
}

export function pruneRecentAccessedIds(ids = [], existingItems = []) {
  if (!Array.isArray(ids) || !Array.isArray(existingItems)) return [];
  const validSet = new Set(existingItems.map((item) => item?.id).filter(Boolean));
  return ids.filter((id) => validSet.has(id));
}

export function resolveRecentAccessedItems(ids = [], existingItems = [], limit = 8) {
  if (!Array.isArray(ids) || !Array.isArray(existingItems) || limit <= 0) {
    return [];
  }
  const byId = new Map();
  for (const item of existingItems) {
    if (item?.id) byId.set(item.id, item);
  }
  const resolved = [];
  for (const id of ids) {
    const match = byId.get(id);
    if (match) {
      resolved.push(match);
      if (resolved.length >= limit) break;
    }
  }
  return resolved;
}

export function loadLibraryViewMode(storage = globalThis?.localStorage) {
  try {
    const val = storage?.getItem?.(VIEW_MODE_STORAGE_KEY);
    return val === 'grid' ? 'grid' : 'list';
  } catch {
    return 'list';
  }
}

export function saveLibraryViewMode(mode, storage = globalThis?.localStorage) {
  try {
    if (mode === 'grid' || mode === 'list') {
      storage?.setItem?.(VIEW_MODE_STORAGE_KEY, mode);
    }
  } catch {
    // Ignore storage failures.
  }
}

export function formatModelShortName(modelName = '') {
  const raw = String(modelName || '').trim();
  if (!raw) return 'Local MiniLM';
  const slashIdx = raw.lastIndexOf('/');
  return slashIdx !== -1 ? raw.slice(slashIdx + 1) : raw;
}

export function classifySearchMatch(item = {}) {
  const semantic = Number(item?.semantic_score || 0);
  const lexical = Number(item?.lexical_score || 0);
  const hasLexical = lexical > 0;

  if (
    hasLexical &&
    (semantic <= 0.12 || (lexical >= 0.45 && lexical >= semantic))
  ) {
    return {
      kind: 'exact',
      label: 'Exact match',
      shortLabel: 'BM25 Exact',
      hasLexical: true,
      hasSemantic: semantic > 0,
    };
  }

  if (hasLexical) {
    return {
      kind: 'hybrid',
      label: 'Exact + Semantic',
      shortLabel: 'BM25 + Dense',
      hasLexical: true,
      hasSemantic: semantic > 0,
    };
  }

  return {
    kind: 'semantic',
    label: 'Semantic match',
    shortLabel: 'Dense / RRF',
    hasLexical: false,
    hasSemantic: true,
  };
}

export function summarizeMatchBreakdown(items = []) {
  let lexicalHits = 0;
  let semanticOnlyHits = 0;

  for (const item of items || []) {
    const match = classifySearchMatch(item);
    if (match.hasLexical) {
      lexicalHits += 1;
    } else {
      semanticOnlyHits += 1;
    }
  }

  return { lexicalHits, semanticOnlyHits };
}

export function loadLibrarySortOrder(storage = globalThis?.localStorage) {
  try {
    const val = storage?.getItem?.(SORT_STORAGE_KEY);
    return LIBRARY_SORT_OPTIONS.includes(val) ? val : 'newest';
  } catch {
    return 'newest';
  }
}

export function saveLibrarySortOrder(sortBy, storage = globalThis?.localStorage) {
  try {
    if (LIBRARY_SORT_OPTIONS.includes(sortBy)) {
      storage?.setItem?.(SORT_STORAGE_KEY, sortBy);
    }
  } catch {
    // Ignore storage failures.
  }
}

function parseTimestampMs(isoString) {
  if (!isoString) return 0;
  const ms = Date.parse(isoString);
  return Number.isNaN(ms) ? 0 : ms;
}

export function filterAndSortLibraryItems(
  items = [],
  { category = 'all', filterQuery = '', sortBy = 'newest' } = {}
) {
  if (!Array.isArray(items)) return [];

  const cleanCategory = String(category || 'all').toLowerCase();
  const q = String(filterQuery || '').trim().toLowerCase();

  const filtered = items.filter((item) => {
    if (!item) return false;
    if (
      cleanCategory !== 'all' &&
      cleanCategory !== 'recent' &&
      item.file_type !== cleanCategory
    ) {
      return false;
    }

    if (!q) return true;
    const haystack = [
      item.filename,
      item.note,
      item.preview,
      getExtensionLabel(item),
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    return haystack.includes(q);
  });

  const sorted = [...filtered];
  if (sortBy === 'name') {
    sorted.sort((a, b) =>
      String(a?.filename || '').localeCompare(String(b?.filename || ''), undefined, {
        sensitivity: 'base',
      })
    );
  } else if (sortBy === 'oldest') {
    sorted.sort((a, b) => {
      const diff = parseTimestampMs(a?.created_at) - parseTimestampMs(b?.created_at);
      if (diff !== 0) return diff;
      return String(a?.filename || '').localeCompare(String(b?.filename || ''));
    });
  } else {
    sorted.sort((a, b) => {
      const diff = parseTimestampMs(b?.created_at) - parseTimestampMs(a?.created_at);
      if (diff !== 0) return diff;
      return String(a?.filename || '').localeCompare(String(b?.filename || ''));
    });
  }

  return sorted;
}
