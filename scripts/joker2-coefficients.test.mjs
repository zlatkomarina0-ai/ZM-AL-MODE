import test from 'node:test';
import assert from 'node:assert/strict';
import {
  JOKER2_BANDS,
  JOKER2_GROUPS,
  JOKER2_TEAM_COUNT,
  JOKER2_TOTAL_CHIEFS,
  JOKER2_TOTAL_PLANNED_WORKERS,
  JOKER2_TOTAL_POSITIONS,
  JOKER2_TOTAL_WORKERS,
  JOKER2_PARLIAMENT_VOTES,
  JOKER2_VOTE_PERCENT,
  classifyCoefficient,
  countJoker2Bands,
  scanMatchCoefficients,
} from '../src/pluton-joker2.ts';

test('defines 100 teams, ten groups of ten workers, and Parliament allocation', () => {
  assert.equal(JOKER2_TEAM_COUNT, 100);
  assert.equal(JOKER2_GROUPS.length, 10);
  assert.deepEqual(JOKER2_GROUPS.map(group => group.workers), Array(10).fill(10));
  assert.equal(JOKER2_TOTAL_WORKERS, 10_000);
  assert.equal(JOKER2_TOTAL_CHIEFS, 100);
  assert.equal(JOKER2_TOTAL_POSITIONS, 10_100);
  assert.equal(JOKER2_TOTAL_PLANNED_WORKERS, 10_000);
  assert.equal(JOKER2_PARLIAMENT_VOTES, 100);
  assert.equal(JOKER2_VOTE_PERCENT, 1);
});

test('uses six disjoint coefficient groups and assigns every boundary exactly once', () => {
  assert.equal(JOKER2_BANDS.length, 6);
  assert.equal(classifyCoefficient(1.99), null);
  assert.equal(classifyCoefficient(2)?.id, 'exact-2');
  assert.equal(classifyCoefficient(2.001)?.id, '2-5');
  assert.equal(classifyCoefficient(4.999)?.id, '2-5');
  assert.equal(classifyCoefficient(5)?.id, '5-10');
  assert.equal(classifyCoefficient(9.999)?.id, '5-10');
  assert.equal(classifyCoefficient(10)?.id, '10-20');
  assert.equal(classifyCoefficient(19.999)?.id, '10-20');
  assert.equal(classifyCoefficient(20)?.id, '20-30');
  assert.equal(classifyCoefficient(30)?.id, '20-30');
  assert.equal(classifyCoefficient(30.001)?.id, '30-plus');
  assert.equal(classifyCoefficient(1000)?.id, '30-plus');
});

test('rejects non-finite and non-numeric coefficient values', () => {
  for (const value of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, 0, -5]) {
    assert.equal(classifyCoefficient(value), null);
  }
});

test('scans supported match fields and numeric-string odds while ignoring malformed rows', () => {
  const rows = scanMatchCoefficients([
    {
      matchId: 'M-1',
      homeTeam: 'Alpha',
      awayTeam: 'Beta',
      odds: { exact: 2, home: 2.5, draw: '5.0', away: '30', high: 31, invalid: 'not odds', empty: '' },
    },
    { sifra: 'M-2', domakin: 'Gamma', gosti: 'Delta', odds: { home: 31 } },
    { matchId: 'M-3', homeTeam: 'No odds', awayTeam: 'Here', odds: null },
    null,
    ['not', 'a', 'match'],
    { matchId: 'M-4', odds: { home: 8 } },
  ]);

  assert.equal(rows.length, 6);
  assert.deepEqual(rows.map(row => row.bandId), [
    'exact-2', '2-5', '5-10', '20-30', '30-plus', '30-plus',
  ]);
  assert.equal(rows[2].coefficient, 5);
  assert.equal(rows[4].matchId, 'M-1');
  assert.equal(rows[5].matchId, 'M-2');
  assert.equal(rows[5].homeTeam, 'Gamma');
  assert.equal(rows[5].awayTeam, 'Delta');
});

test('counts every coefficient group and returns zero for empty groups', () => {
  const rows = scanMatchCoefficients([
    { matchId: 'M-1', homeTeam: 'A', awayTeam: 'B', odds: { exact: 2, small: 3, draw: 5, over: 10, under: 20, max: 31 } },
  ]);
  assert.deepEqual(countJoker2Bands(rows), {
    'exact-2': 1,
    '2-5': 1,
    '5-10': 1,
    '10-20': 1,
    '20-30': 1,
    '30-plus': 1,
  });
  assert.deepEqual(countJoker2Bands([]), {
    'exact-2': 0,
    '2-5': 0,
    '5-10': 0,
    '10-20': 0,
    '20-30': 0,
    '30-plus': 0,
  });
});
