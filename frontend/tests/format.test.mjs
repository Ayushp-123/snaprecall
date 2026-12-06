import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildClipboardImageFilename,
  deriveHighlightTerms,
  formatBytes,
  getExtensionLabel,
  getTypeLabel,
  splitHighlightedSegments,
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
