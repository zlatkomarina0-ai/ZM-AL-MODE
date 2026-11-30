/**
 * JOKER 2 — 100-team parallel coefficient-scanning line.
 * Worker counts describe the planned logical organization, not provisioned machines.
 */

export interface Joker2Band {
  id: string;
  label: string;
  min: number;
  max: number | null;
  inclusiveMax: boolean;
  plannedWorkers: number;
}

export interface Joker2Group {
  number: number;
  id: string;
  name: string;
  workers: number;
  purpose: string;
  bandId?: string;
}

export interface Joker2Coefficient {
  matchId: string;
  homeTeam: string;
  awayTeam: string;
  market: string;
  coefficient: number;
  bandId: string;
  bandLabel: string;
}

export const JOKER2_TEAM_COUNT = 100;
export const JOKER2_CHIEFS_PER_TEAM = 1;
export const JOKER2_GROUPS_PER_TEAM = 10;
export const JOKER2_WORKERS_PER_GROUP = 10;
export const JOKER2_WORKERS_PER_TEAM = JOKER2_GROUPS_PER_TEAM * JOKER2_WORKERS_PER_GROUP;
export const JOKER2_TOTAL_CHIEFS = JOKER2_TEAM_COUNT * JOKER2_CHIEFS_PER_TEAM;
export const JOKER2_TOTAL_WORKERS = JOKER2_TEAM_COUNT * JOKER2_WORKERS_PER_TEAM;
export const JOKER2_TOTAL_POSITIONS = JOKER2_TOTAL_CHIEFS + JOKER2_TOTAL_WORKERS;
export const JOKER2_PARLIAMENT_VOTES = 100;
export const JOKER2_VOTE_PERCENT = 1;

export const JOKER2_BANDS: readonly Joker2Band[] = [
  { id: 'exact-2', label: 'точно 2', min: 2, max: 2, inclusiveMax: true, plannedWorkers: 1_000 },
  { id: '2-5', label: 'над 2 до под 5', min: 2, max: 5, inclusiveMax: false, plannedWorkers: 1_000 },
  { id: '5-10', label: '5 до под 10', min: 5, max: 10, inclusiveMax: false, plannedWorkers: 1_000 },
  { id: '10-20', label: '10 до под 20', min: 10, max: 20, inclusiveMax: false, plannedWorkers: 1_000 },
  { id: '20-30', label: '20 до 30', min: 20, max: 30, inclusiveMax: true, plannedWorkers: 1_000 },
  { id: '30-plus', label: 'над 30', min: 30, max: null, inclusiveMax: false, plannedWorkers: 1_000 },
] as const;

export const JOKER2_TOTAL_PLANNED_WORKERS = JOKER2_TOTAL_WORKERS;

export const JOKER2_GROUPS: readonly Joker2Group[] = [
  { number: 1, id: 'exact-2', name: 'Коефициент точно 2', workers: 10, purpose: 'Одделно ја евидентира граничната вредност 2.', bandId: 'exact-2' },
  { number: 2, id: '2-5', name: 'Коефициенти над 2 до под 5', workers: 10, purpose: 'Ги класифицира коефициентите поголеми од 2 и помали од 5.', bandId: '2-5' },
  { number: 3, id: '5-10', name: 'Коефициенти од 5 до под 10', workers: 10, purpose: 'Ги класифицира коефициентите од 5 до под 10.', bandId: '5-10' },
  { number: 4, id: '10-20', name: 'Коефициенти од 10 до под 20', workers: 10, purpose: 'Ги класифицира коефициентите од 10 до под 20.', bandId: '10-20' },
  { number: 5, id: '20-30', name: 'Коефициенти од 20 до 30', workers: 10, purpose: 'Ги класифицира коефициентите од 20 до 30, вклучително.', bandId: '20-30' },
  { number: 6, id: '30-plus', name: 'Коефициенти над 30', workers: 10, purpose: 'Ги класифицира коефициентите строго поголеми од 30.', bandId: '30-plus' },
  { number: 7, id: 'flaster-scrapers', name: 'ФЛАСТЕР — копачи на податоци', workers: 10, purpose: 'Се прикачува како постојан фластер на секој од 100-те тимови. Сите 10 работници бараат/копаат достапни податоци за тимови, натпревари и коефициенти од конфигурираните извори, бележат извор и време, откриваат промени и дупликати и ги праќаат суровите записи до групите 8–10 и до соодветната коефициентна група. Автоматско веб-скенирање работи само ако е поврзан и конфигуриран вистински извор/краулер.' },
  { number: 8, id: 'teams', name: 'Податоци за тимови', workers: 10, purpose: 'Ги усогласува имињата, идентификаторите и другите достапни податоци за тимовите; означува дупликати и несовпаѓања.' },
  { number: 9, id: 'matches', name: 'Податоци за натпревари', workers: 10, purpose: 'Ги евидентира натпреварите, учесниците, термините и достапните пазари/коефициенти; не измислува податоци што недостигаат.' },
  { number: 10, id: 'processing-control', name: 'Обработка и контрола', workers: 10, purpose: 'Ги спојува резултатите, проверува целосност, дупликати и граници, ги исклучува невалидните вредности и подготвува извештај за шефот.' },
] as const;

export function classifyCoefficient(value: number): Joker2Band | null {
  if (!Number.isFinite(value) || value < 2) return null;
  return JOKER2_BANDS.find(band =>
    value >= band.min && (band.max === null || (band.inclusiveMax ? value <= band.max : value < band.max))
  ) ?? null;
}

export function scanMatchCoefficients(matches: unknown[]): Joker2Coefficient[] {
  const results: Joker2Coefficient[] = [];
  for (const item of matches) {
    if (typeof item !== 'object' || item === null || Array.isArray(item)) continue;
    const record = item as Record<string, unknown>;
    const matchId = String(record.matchId ?? record.sifra ?? '').trim();
    const homeTeam = String(record.homeTeam ?? record.domakin ?? '').trim();
    const awayTeam = String(record.awayTeam ?? record.gosti ?? '').trim();
    if (!matchId || !homeTeam || !awayTeam) continue;
    const odds = record.odds;
    if (typeof odds !== 'object' || odds === null || Array.isArray(odds)) continue;
    for (const [market, rawValue] of Object.entries(odds as Record<string, unknown>)) {
      const coefficient = typeof rawValue === 'number'
        ? rawValue
        : typeof rawValue === 'string' && rawValue.trim() !== ''
          ? Number(rawValue)
          : Number.NaN;
      const band = classifyCoefficient(coefficient);
      if (!band) continue;
      results.push({ matchId, homeTeam, awayTeam, market, coefficient, bandId: band.id, bandLabel: band.label });
    }
  }
  return results;
}

export function countJoker2Bands(rows: Joker2Coefficient[]): Record<string, number> {
  return Object.fromEntries(JOKER2_BANDS.map(band => [band.id, rows.filter(row => row.bandId === band.id).length]));
}
