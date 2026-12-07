import test from 'node:test';
import assert from 'node:assert/strict';
import {
  appendFilesToQueue,
  buildClipboardImageFilename,
  classifySearchMatch,
  CONTEXT_TAGS,
  deriveHighlightTerms,
  deriveQuickQueries,
  detectCaptureKind,
  filterAndSortLibraryItems,
  formatBatchSummary,
  formatBytes,
  formatModelShortName,
  getExtensionLabel,
  getTypeLabel,
  hasContextTag,
  LIBRARY_SORT_OPTIONS,
  loadLibrarySortOrder,
  loadLibraryViewMode,
  loadRecentAccessedIds,
  pruneRecentAccessedIds,
  RECENT_ACCESSED_STORAGE_KEY,
  recordRecentAccessedId,
  resolveRecentAccessedItems,
  saveLibrarySortOrder,
  saveLibraryViewMode,
  saveRecentAccessedIds,
  splitHighlightedSegments,
  summarizeMatchBreakdown,
  toggleContextTag,
} from '../src/utils/format.js';

test('formatBytes formats bytes, KB, and MB cleanly', () => {
  assert.equal(formatBytes(512), '512 B');
  assert.equal(formatBytes(2048), '2.0 KB');
  assert.equal(formatBytes(250 * 1024), '250 KB');
  assert.equal(formatBytes(1.5 * 1024 * 1024), '1.5 MB');
});

test('getExtensionLabel and getTypeLabel resolve document kinds accurately', () => {
  assert.equal(
    getExtensionLabel({ filename: 'error_shot.PNG', file_type: 'image' }),
    'PNG'
  );
  assert.equal(
    getExtensionLabel({ filename: 'untitled', file_type: 'pdf' }),
    'PDF'
  );
  assert.equal(getTypeLabel('image'), 'Screenshot');
  assert.equal(getTypeLabel('pdf'), 'PDF Document');
  assert.equal(getTypeLabel('note'), 'Text Note');
});

test('deriveHighlightTerms deduplicates and orders longest-first', () => {
  const terms = deriveHighlightTerms(['postgres', 'econnrefused'], 'Postgres DB port');
  assert.deepEqual(terms, ['econnrefused', 'postgres', 'port', 'db']);
});

test('splitHighlightedSegments safely splits matched terms without HTML injection', () => {
  const segments = splitHighlightedSegments(
    'FATAL: <script> ECONNREFUSED on PostgreSQL port',
    ['econnrefused', 'postgresql']
  );
  assert.deepEqual(segments, [
    { text: 'FATAL: <script> ', matched: false },
    { text: 'ECONNREFUSED', matched: true },
    { text: ' on ', matched: false },
    { text: 'PostgreSQL', matched: true },
    { text: ' port', matched: false },
  ]);
});

test('buildClipboardImageFilename formats timestamped filenames by mime type', () => {
  const sampleDate = new Date(2026, 11, 6, 11, 30);
  assert.equal(
    buildClipboardImageFilename('image/png', sampleDate),
    'clipboard-2026-12-06-1130.png'
  );
  assert.equal(
    buildClipboardImageFilename('image/jpeg', sampleDate),
    'clipboard-2026-12-06-1130.jpg'
  );
  assert.equal(
    buildClipboardImageFilename('image/webp', sampleDate),
    'clipboard-2026-12-06-1130.webp'
  );
});

test('appendFilesToQueue appends multi-file batches, avoids non-clipboard duplicates, and keeps clipboard items', () => {
  let seq = 0;
  const fakeCreateId = () => `id-${++seq}`;
  const fakePreview = (file) => `blob:${file.name}`;

  const f1 = new File(['a'], 'screen.png', { type: 'image/png', lastModified: 100 });
  const f2 = new File(['b'], 'spec.pdf', { type: 'application/pdf', lastModified: 200 });
  const f3 = new File(['a'], 'screen.png', { type: 'image/png', lastModified: 100 });
  const clip1 = new File(['c1'], 'clipboard-2026-12-07-1857.png', { type: 'image/png' });
  const clip2 = new File(['c2'], 'clipboard-2026-12-07-1857.png', { type: 'image/png' });

  assert.equal(detectCaptureKind(f1), 'image');
  assert.equal(detectCaptureKind(f2), 'pdf');

  let queue = appendFilesToQueue([], [f1, f2], {
    createId: fakeCreateId,
    createPreviewUrl: fakePreview,
  });
  assert.equal(queue.length, 2);
  assert.equal(queue[0].previewUrl, 'blob:screen.png');
  assert.equal(queue[1].previewUrl, '');

  // Re-adding exact same OS file skips duplicate row while appending new files
  queue = appendFilesToQueue(queue, [f3], {
    createId: fakeCreateId,
    createPreviewUrl: fakePreview,
  });
  assert.equal(queue.length, 2);

  // Pasting clipboard screenshots appends without wiping existing queue
  queue = appendFilesToQueue(queue, [clip1], {
    fromClipboard: true,
    createId: fakeCreateId,
    createPreviewUrl: fakePreview,
  });
  queue = appendFilesToQueue(queue, [clip2], {
    fromClipboard: true,
    createId: fakeCreateId,
    createPreviewUrl: fakePreview,
  });
  assert.equal(queue.length, 4);
  assert.equal(queue[2].fromClipboard, true);
  assert.equal(queue[3].fromClipboard, true);
});

test('formatBatchSummary formats partial, clean, and failed batch outcomes', () => {
  assert.equal(
    formatBatchSummary({ total: 3, indexed: 3, duplicates: 0, errors: 0 }),
    'Indexed 3 of 3 items'
  );
  assert.equal(
    formatBatchSummary({ total: 5, indexed: 4, duplicates: 1, errors: 0 }),
    'Indexed 4 of 5 items (1 duplicate skipped)'
  );
  assert.equal(
    formatBatchSummary({ total: 5, indexed: 2, duplicates: 2, errors: 1 }),
    'Indexed 2 of 5 items (2 duplicates skipped, 1 failed)'
  );
});

test('hasContextTag and toggleContextTag cleanly add and remove one-tap tags', () => {
  assert.deepEqual(CONTEXT_TAGS, ['Error', 'Receipt', 'Snippet', 'Link/Note']);
  let note = '';
  note = toggleContextTag(note, 'Error');
  assert.equal(note, 'Error');
  assert.equal(hasContextTag(note, 'Error'), true);
  assert.equal(hasContextTag(note, 'error'), true);

  note = toggleContextTag(note, 'Receipt');
  assert.equal(note, 'Error, Receipt');

  note = toggleContextTag('See error screenshot', 'Error');
  assert.equal(note, 'See error screenshot, Error');

  note = toggleContextTag(note, 'Error');
  assert.equal(note, 'See error screenshot');
});

test('deriveQuickQueries extracts diverse non-boilerplate keywords across items', () => {
  assert.deepEqual(deriveQuickQueries([]), []);
  const queries = deriveQuickQueries(
    [
      {
        filename: 'Screenshot-2026-12-02-160647.png',
        note: 'Postgres connection timeout',
        preview: 'ECONNREFUSED 127.0.0.1:5432',
      },
      {
        filename: 'docker_compose_prod.md',
        note: '',
        preview: 'uvicorn worker settings and healthcheck',
      },
      {
        filename: 'firebase_auth.pdf',
        note: 'OAuth callback failure',
        preview: 'FirebaseOptions initialization check',
      },
      {
        filename: 'billing_receipt.png',
        note: 'Cloudflare invoice renewal',
        preview: 'Payment total 49 USD',
      },
    ],
    4
  );
  // Expects one distinct lead term from each of the 4 vault items rather than clustering on item 1
  assert.deepEqual(queries, ['Postgres', 'docker', 'OAuth', 'Cloudflare']);
});

test('recentlyAccessed helpers record, deduplicate, prune, and resolve documents safely', () => {
  const backing = new Map();
  const mockStorage = {
    getItem: (key) => (backing.has(key) ? backing.get(key) : null),
    setItem: (key, val) => backing.set(key, String(val)),
  };

  let ids = loadRecentAccessedIds(mockStorage);
  assert.deepEqual(ids, []);

  ids = recordRecentAccessedId(ids, 'doc-1');
  ids = recordRecentAccessedId(ids, 'doc-2');
  ids = recordRecentAccessedId(ids, 'doc-1');
  assert.deepEqual(ids, ['doc-1', 'doc-2']);

  saveRecentAccessedIds(ids, mockStorage);
  assert.equal(backing.has(RECENT_ACCESSED_STORAGE_KEY), true);
  assert.deepEqual(loadRecentAccessedIds(mockStorage), ['doc-1', 'doc-2']);

  const vault = [
    { id: 'doc-1', filename: 'alpha.png' },
    { id: 'doc-3', filename: 'gamma.pdf' },
  ];
  const pruned = pruneRecentAccessedIds(ids, vault);
  assert.deepEqual(pruned, ['doc-1']);

  const resolved = resolveRecentAccessedItems(['doc-2', 'doc-1', 'doc-3'], vault, 2);
  assert.deepEqual(
    resolved.map((item) => item.id),
    ['doc-1', 'doc-3']
  );

  // Corrupt storage returns [] cleanly without throwing
  const corruptStorage = { getItem: () => '{bad json' };
  assert.deepEqual(loadRecentAccessedIds(corruptStorage), []);
  assert.equal(formatModelShortName('sentence-transformers/all-MiniLM-L6-v2'), 'all-MiniLM-L6-v2');
});

test('classifySearchMatch and summarizeMatchBreakdown distinguish lexical, hybrid, and semantic hits', () => {
  const exactHit = { semantic_score: 0.08, lexical_score: 0.72 };
  const strongExactHit = { semantic_score: 0.41, lexical_score: 0.89 };
  const hybridHit = { semantic_score: 0.76, lexical_score: 0.48 };
  const semanticHit = { semantic_score: 0.68, lexical_score: 0 };

  assert.equal(classifySearchMatch(exactHit).kind, 'exact');
  assert.equal(classifySearchMatch(exactHit).label, 'Exact match');
  assert.equal(classifySearchMatch(strongExactHit).kind, 'exact');

  assert.equal(classifySearchMatch(hybridHit).kind, 'hybrid');
  assert.equal(classifySearchMatch(hybridHit).label, 'Exact + Semantic');

  assert.equal(classifySearchMatch(semanticHit).kind, 'semantic');
  assert.equal(classifySearchMatch(semanticHit).label, 'Semantic match');

  assert.deepEqual(
    summarizeMatchBreakdown([exactHit, hybridHit, semanticHit]),
    { lexicalHits: 2, semanticOnlyHits: 1 }
  );
});

test('filterAndSortLibraryItems filters by category and text and sorts by newest, oldest, and name', () => {
  const sampleItems = [
    {
      id: '1',
      filename: 'zeta_screenshot.png',
      file_type: 'image',
      note: 'Auth timeout',
      preview: '504 Gateway',
      created_at: '2026-12-01T10:00:00Z',
    },
    {
      id: '2',
      filename: 'Alpha_spec.pdf',
      file_type: 'pdf',
      note: 'Architecture',
      preview: 'Vector retrieval chunks',
      created_at: '2026-12-03T10:00:00Z',
    },
    {
      id: '3',
      filename: 'beta_runbook.md',
      file_type: 'note',
      note: 'Deploy checklist',
      preview: 'uvicorn worker',
      created_at: '2026-12-02T10:00:00Z',
    },
  ];

  // Newest first
  assert.deepEqual(
    filterAndSortLibraryItems(sampleItems, { sortBy: 'newest' }).map((i) => i.id),
    ['2', '3', '1']
  );
  // Oldest first
  assert.deepEqual(
    filterAndSortLibraryItems(sampleItems, { sortBy: 'oldest' }).map((i) => i.id),
    ['1', '3', '2']
  );
  // Name alphabetical (case-insensitive)
  assert.deepEqual(
    filterAndSortLibraryItems(sampleItems, { sortBy: 'name' }).map((i) => i.id),
    ['2', '3', '1']
  );
  // Category filter + text search within files
  assert.deepEqual(
    filterAndSortLibraryItems(sampleItems, {
      category: 'pdf',
      filterQuery: 'retrieval',
      sortBy: 'newest',
    }).map((i) => i.id),
    ['2']
  );
  assert.deepEqual(
    filterAndSortLibraryItems(sampleItems, {
      category: 'all',
      filterQuery: 'timeout',
    }).map((i) => i.id),
    ['1']
  );
});

test('library view and sort preferences load/save safely with fallbacks', () => {
  assert.deepEqual(LIBRARY_SORT_OPTIONS, ['newest', 'oldest', 'name']);
  const backing = new Map();
  const mockStorage = {
    getItem: (k) => (backing.has(k) ? backing.get(k) : null),
    setItem: (k, v) => backing.set(k, String(v)),
  };

  assert.equal(loadLibraryViewMode(mockStorage), 'list');
  assert.equal(loadLibrarySortOrder(mockStorage), 'newest');

  saveLibraryViewMode('grid', mockStorage);
  saveLibrarySortOrder('name', mockStorage);

  assert.equal(loadLibraryViewMode(mockStorage), 'grid');
  assert.equal(loadLibrarySortOrder(mockStorage), 'name');

  // Invalid values do not corrupt state
  saveLibrarySortOrder('invalid', mockStorage);
  assert.equal(loadLibrarySortOrder(mockStorage), 'name');
});
