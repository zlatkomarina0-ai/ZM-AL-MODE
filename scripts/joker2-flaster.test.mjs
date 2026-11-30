import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fetchConfiguredSource, parseSourceList, runFlaster, validateSourceUrl } from './joker2-flaster.mjs';

test('parses source lists and enforces HTTPS plus explicit host allowlist', () => {
  assert.deepEqual(parseSourceList('https://one.example/a,\nhttps://two.example/b'), ['https://one.example/a', 'https://two.example/b']);
  assert.equal(validateSourceUrl('https://data.example/feed', new Set(['data.example'])).hostname, 'data.example');
  assert.throws(() => validateSourceUrl('http://data.example/feed', new Set(['data.example'])), /HTTPS/);
  assert.throws(() => validateSourceUrl('https://other.example/feed', new Set(['data.example'])), /not in JOKER2_ALLOWED_HOSTS/);
  assert.throws(() => validateSourceUrl('https://user:pass@data.example/feed', new Set(['data.example'])), /credentials/);
});

test('fetches JSON matches, records source/time and normalizes common fields', async () => {
  const result = await fetchConfiguredSource('https://data.example/feed', {
    allowedHosts: new Set(['data.example']),
    now: () => new Date('2026-11-30T00:00:00.000Z'),
    fetchImpl: async () => new Response(JSON.stringify({ matches: [
      { id: 'M1', home: 'Alpha', away: 'Beta', odds: { home: 2.4 } },
      { id: 'M2', domakin: 'Gamma', gosti: 'Delta', odds: { away: 31 } },
      { id: 'M3', home: '', away: 'Missing' },
    ] }), { status: 200, headers: { 'content-type': 'application/json' } }),
  });
  assert.equal(result.matchCount, 2);
  assert.equal(result.matches[0].matchId, 'M1');
  assert.equal(result.matches[1].homeTeam, 'Gamma');
  assert.equal(result.fetchedAt, '2026-11-30T00:00:00.000Z');
});

test('writes explicit no-source status without making network requests', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'joker2-flaster-'));
  try {
    const report = await runFlaster({ env: {}, outputDir: dir });
    assert.equal(report.status, 'skipped_no_sources');
    const saved = JSON.parse(await readFile(join(dir, 'flaster-report.json'), 'utf8'));
    assert.equal(saved.status, 'skipped_no_sources');
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test('deduplicates identical matches across configured sources', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'joker2-flaster-'));
  const env = { JOKER2_SOURCE_URLS: 'https://data.example/a,https://data.example/b', JOKER2_ALLOWED_HOSTS: 'data.example' };
  try {
    const report = await runFlaster({
      env, outputDir: dir,
      now: () => new Date('2026-11-30T00:00:00.000Z'),
      fetchImpl: async () => new Response(JSON.stringify([{ id: 'M1', home: 'Alpha', away: 'Beta', odds: { home: 2.4 } }]), { headers: { 'content-type': 'application/json' } }),
    });
    assert.equal(report.status, 'completed');
    assert.equal(report.totalFetchedMatches, 2);
    assert.equal(report.uniqueMatches, 1);
    assert.equal(report.matches[0].source, 'https://data.example/a');
  } finally { await rm(dir, { recursive: true, force: true }); }
});
