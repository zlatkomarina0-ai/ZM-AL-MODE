import test from 'node:test';
import assert from 'node:assert/strict';
import { fetchConfiguredSource, parseSportLifePdfTable } from './joker2-flaster.mjs';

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

test('parses the real SportLife PDF column order (league, time, code, teams, 1-X-2)', () => {
  const text = [
    'AR SC 00:00 4232 Boca Juniors – Platense 1.58 3.45 5.80 3.20',
    'DK CU 20:00 2850 Lyngby – Nordsjaelland 4.50 4.00 1.57 2.12',
  ].join('\\n');
  const matches = parseSportLifePdfTable(text);
  assert.equal(matches.length, 2);
  assert.deepEqual(matches.map(match => [match.matchId, match.homeTeam, match.awayTeam]), [
    ['4232', 'Boca Juniors', 'Platense'],
    ['2850', 'Lyngby', 'Nordsjaelland'],
  ]);
  assert.equal(matches[0].league, 'AR SC');
  assert.equal(matches[0].odds.home, 1.58);
  assert.equal(matches[0].odds.draw, 3.45);
  assert.equal(matches[0].odds.away, 5.8);
});

test('parses a table-shaped SportLife PDF row with time, code, teams and 1-X-2 odds', () => {
  const text = [
    'England Premier League',
    'Sa 18:00 12345 Arsenal 2.10 3.20 3.50 Chelsea 1.80 2.00',
    'Ne 20:45 12346 Real Madrid 1.65 3.80 5.20 Valencia 1.90 1.95',
  ].join('\n');
  const matches = parseSportLifePdfTable(text);
  assert.equal(matches.length, 2);
  assert.deepEqual(matches.map(match => [match.matchId, match.homeTeam, match.awayTeam]), [
    ['12345', 'Arsenal', 'Chelsea'],
    ['12346', 'Real Madrid', 'Valencia'],
  ]);
  assert.equal(matches[0].odds.home, 2.1);
  assert.equal(matches[0].odds.draw, 3.2);
  assert.equal(matches[0].odds.away, 3.5);
  assert.equal(matches[0].vreme, '18:00');
});
