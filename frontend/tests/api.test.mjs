import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildApiUrl,
  getConfiguredApiBase,
  ingestFile,
  ingestQuickNote,
  normalizeApiBase,
  resolveFileUrl,
  sanitizeSafeHref,
} from '../src/api.js';

test('normalizeApiBase, buildApiUrl, and resolveFileUrl handle trailing slashes', () => {
  assert.equal(normalizeApiBase('http://127.0.0.1:8000/// '), 'http://127.0.0.1:8000');
  assert.equal(buildApiUrl('/api/health', ''), '/api/health');
  assert.equal(
    buildApiUrl('api/search?q=test', 'http://127.0.0.1:8000/'),
    'http://127.0.0.1:8000/api/search?q=test'
  );
  assert.equal(
    resolveFileUrl('/files/sample.png', 'http://127.0.0.1:8000/'),
    'http://127.0.0.1:8000/files/sample.png'
  );
  assert.equal(
    resolveFileUrl('https://example.com/a.png', 'http://127.0.0.1:8000'),
    'https://example.com/a.png'
  );
  assert.equal(getConfiguredApiBase('https://api.example.com/'), 'https://api.example.com');
  assert.equal(getConfiguredApiBase(''), '');
});

test('sanitizeSafeHref and resolveFileUrl reject unsafe URL schemes and protocol-relative escapes', () => {
  assert.equal(sanitizeSafeHref('javascript:alert(1)'), '');
  assert.equal(sanitizeSafeHref('  JaVaScRiPt:alert(1) '), '');
  assert.equal(sanitizeSafeHref('data:text/html,<script>alert(1)</script>'), '');
  assert.equal(sanitizeSafeHref('file:///etc/passwd'), '');
  assert.equal(sanitizeSafeHref('//evil.example.com/payload.png'), '');
  assert.equal(sanitizeSafeHref('/\\evil.example.com'), '');
  assert.equal(sanitizeSafeHref('/files/sample.png\x00.png'), '');

  assert.equal(resolveFileUrl('javascript:alert(1)', ''), '');
  assert.equal(resolveFileUrl('//evil.example.com/a.png', ''), '');
  assert.equal(resolveFileUrl('/files/doc_1.pdf#page=3', ''), '/files/doc_1.pdf#page=3');
  assert.equal(
    resolveFileUrl('/files/doc_1.pdf#page=3', 'https://api.example.com/'),
    'https://api.example.com/files/doc_1.pdf#page=3'
  );
});

test('ingestFile surfaces duplicateOf on 409 and sends allow_duplicate when forced', async () => {
  const originalFetch = globalThis.fetch;
  const calls = [];

  globalThis.fetch = async (url, init) => {
    calls.push({ url, init });
    if (calls.length === 1) {
      return new Response(
        JSON.stringify({
          detail: 'Duplicate item already exists in vault.',
          duplicate_of: { id: 'abc123', filename: 'existing.png' },
        }),
        { status: 409, headers: { 'Content-Type': 'application/json' } }
      );
    }
    return new Response(
      JSON.stringify({ id: 'forced456', filename: 'existing.png' }),
      { status: 201, headers: { 'Content-Type': 'application/json' } }
    );
  };

  try {
    const file = new File(['png-bytes'], 'copy.png', { type: 'image/png' });
    await assert.rejects(
      () => ingestFile(file, 'context'),
      (err) => {
        assert.equal(err.status, 409);
        assert.equal(err.message, 'Duplicate item already exists in vault.');
        assert.deepEqual(err.duplicateOf, {
          id: 'abc123',
          filename: 'existing.png',
        });
        return true;
      }
    );

    const created = await ingestFile(file, 'context', { force: true });
    assert.equal(created.id, 'forced456');
    assert.equal(calls[1].init.body.get('allow_duplicate'), 'true');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('ingestQuickNote surfaces duplicateOf on 409 and sends allow_duplicate when forced', async () => {
  const originalFetch = globalThis.fetch;
  const bodies = [];

  globalThis.fetch = async (_url, init) => {
    bodies.push(JSON.parse(init.body));
    if (bodies.length === 1) {
      return new Response(
        JSON.stringify({
          detail: 'Duplicate item already exists in vault.',
          duplicate_of: { id: 'note1', filename: 'Runbook.md' },
        }),
        { status: 409, headers: { 'Content-Type': 'application/json' } }
      );
    }
    return new Response(
      JSON.stringify({ id: 'note2', filename: 'Runbook.md' }),
      { status: 201, headers: { 'Content-Type': 'application/json' } }
    );
  };

  try {
    await assert.rejects(
      () => ingestQuickNote({ title: 'Runbook', content: 'Restart worker', note: 'ops' }),
      (err) => {
        assert.equal(err.status, 409);
        assert.equal(err.duplicateOf.id, 'note1');
        return true;
      }
    );
    assert.equal(bodies[0].allow_duplicate, false);

    const created = await ingestQuickNote(
      { title: 'Runbook', content: 'Restart worker', note: 'ops' },
      { force: true }
    );
    assert.equal(created.id, 'note2');
    assert.equal(bodies[1].allow_duplicate, true);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
