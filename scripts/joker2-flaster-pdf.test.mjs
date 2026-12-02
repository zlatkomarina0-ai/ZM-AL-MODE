import test from 'node:test';
import assert from 'node:assert/strict';
import { fetchConfiguredSource } from './joker2-flaster.mjs';

test('extracts SportLife-style text from a bounded PDF response', async () => {
  const pdfBytes = Buffer.from('%PDF-1.7\nmock pdf bytes');
  const result = await fetchConfiguredSource('https://data.example/bulletin.pdf', {
    allowedHosts: new Set(['data.example']),
    fetchImpl: async () => new Response(pdfBytes, { status: 200, headers: { 'content-type': 'application/pdf', 'content-length': String(pdfBytes.length) } }),
    pdfToText: async bytes => {
      assert.equal(bytes.subarray(0, 5).toString('ascii'), '%PDF-');
      return 'England Premier League\nArsenal : Chelsea\n18:00\n12345\nКонечен Тип 1.8 X3.2 4.2\nГГ1.7 НГ2.0\n0-1 гол2.2 2+1.5';
    },
    now: () => new Date('2026-12-03T00:00:00.000Z'),
  });
  assert.equal(result.status, 'completed');
  assert.equal(result.contentType, 'application/pdf');
  assert.equal(result.matchCount, 1);
  assert.equal(result.matches[0].homeTeam, 'Arsenal');
  assert.equal(result.matches[0].awayTeam, 'Chelsea');
});

test('rejects a PDF URL returning non-PDF bytes', async () => {
  await assert.rejects(fetchConfiguredSource('https://data.example/bulletin.pdf', {
    allowedHosts: new Set(['data.example']),
    fetchImpl: async () => new Response('not a pdf', { status: 200, headers: { 'content-type': 'application/pdf' } }),
    pdfToText: async () => '',
  }), /invalid PDF data/);
});
