import test from 'node:test';
import assert from 'node:assert/strict';
import { fetchConfiguredSource } from './joker2-flaster.mjs';

test('extracts SportLife-style match text from HTML line breaks and closing tags', async () => {
  const html = '<h2>England Premier League</h2><div>Arsenal : Chelsea<br>18:00<br>12345<br>Конечен Тип 1.8 X3.2 4.2<br>ГГ1.7 НГ2.0<br>0-1 гол2.2 2+1.5</div>';
  const result = await fetchConfiguredSource('https://data.example/bulletin', {
    allowedHosts: new Set(['data.example']),
    fetchImpl: async () => new Response(html, { status: 200, headers: { 'content-type': 'text/html; charset=utf-8' } }),
    now: () => new Date('2026-11-30T00:00:00.000Z'),
  });
  assert.equal(result.status, 'completed');
  assert.equal(result.matchCount, 1);
  assert.equal(result.matches[0].homeTeam, 'Arsenal');
  assert.equal(result.matches[0].awayTeam, 'Chelsea');
  assert.equal(result.matches[0].odds.home, 1.8);
});
