import { mkdir, readFile, writeFile, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { pathToFileURL } from 'node:url';
import { parseSportLifeText } from './pluton-scheduled.mjs';

const MAX_SOURCE_BYTES = 2_000_000;
const TIMEOUT_MS = 12_000;
const execFileAsync = promisify(execFile);

async function convertPdfToText(bytes) {
  const dir = await mkdtemp(join(tmpdir(), 'joker2-pdf-'));
  const input = join(dir, 'source.pdf');
  try {
    await writeFile(input, bytes);
    const { stdout } = await execFileAsync('pdftotext', ['-layout', '-enc', 'UTF-8', input, '-'], { timeout: TIMEOUT_MS, maxBuffer: MAX_SOURCE_BYTES * 4 });
    return stdout;
  } catch (error) {
    if (error && error.code === 'ENOENT') throw new Error('PDF extraction tool pdftotext is unavailable.');
    throw new Error('Could not extract text from PDF source.');
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

// SportLife PDF tables commonly export each match as: day/time, code, home team,
// 1/X/2 odds, away team, then additional markets. Keep this parser separate from
// the legacy free-text parser so PDF layout differences do not change text inputs.
export function parseSportLifePdfTable(text) {
  const lines = String(text ?? '').split(/\r?\n/);
  const matches = [];
  let league = 'Непозната Лига';
  let sport = 'Фудбал';

  for (const rawLine of lines) {
    const line = rawLine.trim().replace(/\s+/g, ' ');
    if (!line) continue;
    if (/Кошарка|Basketball/i.test(line)) sport = 'Кошарка';
    else if (/Ракомет|Handball/i.test(line)) sport = 'Ракомет';
    else if (/Тенис|Tennis/i.test(line)) sport = 'Тенис';
    else if (/Хокеј|Hockey/i.test(line)) sport = 'Хокеј';

    if (/league|liga|лига|cup|куп/i.test(line) && !/\d{1,2}:\d{2}/.test(line) && line.length < 100) {
      league = line;
      continue;
    }

    const number = value => Number.parseFloat(value.replace(',', '.'));
    // Actual SportLife table layout: league code, time, event code, Home – Away, then 1/X/2.
    const tableRow = line.match(/^([A-ZА-Я]{2,5})\\s+(?:Пе\\s+|Са\\s+|Не\\s+|По\\s+|Pe\\s+|Sa\\s+|Ne\\s+|Po\\s+)?(\\d{1,2}:\\d{2})\\s+(\\d{3,6})\\s+(.+?)\\s+[–—]\\s+(.+?)\\s+(\\d+(?:[.,]\\d+)?)\\s+(\\d+(?:[.,]\\d+)?)\\s+(\\d+(?:[.,]\\d+)?)(?:\\s|$)/i);
    if (tableRow) {
      const homeTeam = tableRow[4].trim();
      const awayTeam = tableRow[5].trim();
      if (homeTeam && awayTeam) {
        matches.push({
          matchId: tableRow[3], homeTeam, awayTeam, sport,
          league: tableRow[1], liga: tableRow[1],
          vreme: tableRow[2], sifra: tableRow[3],
          odds: { home: number(tableRow[6]), draw: number(tableRow[7]), away: number(tableRow[8]) },
        });
        continue;
      }
    }
    const row = line.match(/^(?:Пе|Са|Не|По|Pe|Sa|Ne|Po)\\s+(\\d{1,2}:\\d{2})\\s+(\\d{3,6})\\s+(.+?)\\s+(\\d+(?:[.,]\\d+)?)\\s+(\\d+(?:[.,]\\d+)?)\\s+(\\d+(?:[.,]\\d+)?)\\s+(.+?)(?:\\s+\\d+(?:[.,]\\d+)?(?:\\s|$))/i);
    if (!row) continue;
    const homeTeam = row[3].trim();
    const awayTeam = row[7].trim();
    if (!homeTeam || !awayTeam || /^\\d/.test(homeTeam) || /^\\d/.test(awayTeam)) continue;
    matches.push({
      matchId: row[2],
      homeTeam,
      awayTeam,
      sport,
      league,
      liga: league,
      vreme: row[1],
      sifra: row[2],
      odds: { home: number(row[4]), draw: number(row[5]), away: number(row[6]) },
    });
  }
  return matches;
}

export function parseSourceList(raw = '') {
  return String(raw).split(/[\n,;]/).map(value => value.trim()).filter(Boolean);
}

export function validateSourceUrl(raw, allowedHosts) {
  let url;
  try { url = new URL(raw); } catch { throw new Error('Invalid source URL.'); }
  if (url.protocol !== 'https:') throw new Error('Only HTTPS sources are allowed.');
  if (url.username || url.password) throw new Error('Source URL must not contain embedded credentials.');
  if (url.port && url.port !== '443') throw new Error('Non-standard ports are not allowed.');
  const host = url.hostname.toLowerCase();
  if (!allowedHosts.has(host)) throw new Error('Source host is not in JOKER2_ALLOWED_HOSTS: ' + host);
  return url;
}

function normalizeRecords(payload) {
  const rows = Array.isArray(payload) ? payload
    : payload && typeof payload === 'object' && Array.isArray(payload.matches) ? payload.matches
    : payload && typeof payload === 'object' && Array.isArray(payload.events) ? payload.events
    : null;
  if (!rows) return [];
  return rows.filter(row => row && typeof row === 'object' && !Array.isArray(row)).map((row, i) => ({
    matchId: String(row.matchId ?? row.id ?? row.sifra ?? 'SRC-' + (i + 1)),
    homeTeam: String(row.homeTeam ?? row.home ?? row.domakin ?? ''),
    awayTeam: String(row.awayTeam ?? row.away ?? row.gosti ?? ''),
    sport: row.sport ?? '',
    league: row.league ?? row.liga ?? '',
    vreme: row.vreme ?? row.startTime ?? row.date ?? '',
    odds: row.odds && typeof row.odds === 'object' ? row.odds : {},
  })).filter(row => row.homeTeam.trim() && row.awayTeam.trim());
}

export async function fetchConfiguredSource(rawUrl, { allowedHosts, fetchImpl = fetch, now = () => new Date(), pdfToText = convertPdfToText } = {}) {
  const url = validateSourceUrl(rawUrl, allowedHosts ?? new Set());
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetchImpl(url, {
      method: 'GET',
      redirect: 'error',
      signal: controller.signal,
      headers: { accept: 'application/json, text/plain;q=0.9, text/html;q=0.7', 'user-agent': 'ZLATKO-JOKER2-FLASTER/1.0 (+configured-source-fetcher)' },
    });
    if (!response.ok) throw new Error('Source returned HTTP ' + response.status + '.');
    const type = (response.headers.get('content-type') ?? '').toLowerCase();
    const isPdf = type.includes('application/pdf') || url.pathname.toLowerCase().endsWith('.pdf');
    if (!(type.includes('json') || type.startsWith('text/') || isPdf)) throw new Error('Unsupported source content type.');
    const declaredLength = Number(response.headers.get('content-length') ?? 0);
    if (declaredLength > MAX_SOURCE_BYTES) throw new Error('Source response exceeds 2 MB limit.');
    let matches = [];
    if (isPdf) {
      const bytes = Buffer.from(await response.arrayBuffer());
      if (bytes.byteLength > MAX_SOURCE_BYTES) throw new Error('Source response exceeds 2 MB limit.');
      if (bytes.length < 5 || bytes.subarray(0, 5).toString('ascii') !== '%PDF-') throw new Error('Source claims PDF but returned invalid PDF data.');
      const extracted = await pdfToText(bytes);
      if (Buffer.byteLength(extracted, 'utf8') > MAX_SOURCE_BYTES * 4) throw new Error('Extracted PDF text exceeds processing limit.');
      matches = parseSportLifeText(extracted);
      if (!matches.length) matches = parseSportLifePdfTable(extracted);
    } else {
      const body = await response.text();
      if (Buffer.byteLength(body, 'utf8') > MAX_SOURCE_BYTES) throw new Error('Source response exceeds 2 MB limit.');
      if (type.includes('json')) {
        let parsed;
        try { parsed = JSON.parse(body); } catch { throw new Error('Source claims JSON but returned invalid JSON.'); }
        matches = normalizeRecords(parsed);
      } else {
        const textBody = type.includes('html')
          ? body.replace(/<\s*br\s*\/?\s*>/gi, '\n')
              .replace(/<\s*\/(?:div|p|li|tr|h[1-6])\s*>/gi, '\n')
              .replace(/<[^>]*>/g, ' ')
              .replace(/&nbsp;/gi, ' ')
              .replace(/&amp;/gi, '&')
              .replace(/&lt;/gi, '<')
              .replace(/&gt;/gi, '>')
              .replace(/&#39;|&apos;/gi, "'")
              .replace(/&quot;/gi, '"')
          : body;
        matches = parseSportLifeText(textBody);
      }
    }
    return {
      source: url.origin + url.pathname,
      fetchedAt: now().toISOString(),
      contentType: type || 'unknown',
      status: 'completed',
      matchCount: matches.length,
      matches,
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function runFlaster({ env = process.env, outputDir = env.JOKER2_OUTPUT_DIR || 'artifacts/joker2-flaster', fetchImpl = fetch, now = () => new Date() } = {}) {
  const urls = parseSourceList(env.JOKER2_SOURCE_URLS);
  const allowedHosts = new Set(parseSourceList(env.JOKER2_ALLOWED_HOSTS).map(host => host.toLowerCase()));
  if (!urls.length) {
    const report = { status: 'skipped_no_sources', fetchedAt: now().toISOString(), message: 'Set JOKER2_SOURCE_URLS and JOKER2_ALLOWED_HOSTS to enable the FLASTER. No sources were contacted.', sources: [], matches: [] };
    await mkdir(resolve(outputDir), { recursive: true });
    await writeFile(resolve(outputDir, 'flaster-report.json'), JSON.stringify(report, null, 2) + '\n');
    return report;
  }
  if (!allowedHosts.size) throw new Error('JOKER2_ALLOWED_HOSTS must explicitly allow every configured source host.');
  const sources = [];
  for (const url of urls) {
    try { sources.push(await fetchConfiguredSource(url, { allowedHosts, fetchImpl, now })); }
    catch (error) {
      sources.push({ source: (() => { try { const u = new URL(url); return u.origin + u.pathname; } catch { return '[invalid URL]'; } })(), fetchedAt: now().toISOString(), status: 'failed', error: error instanceof Error ? error.message : 'Unknown source error', matchCount: 0, matches: [] });
    }
  }
  const seen = new Set();
  const matches = [];
  for (const source of sources) for (const match of source.matches ?? []) {
    const key = [match.matchId.toLowerCase(), match.homeTeam.toLowerCase().trim(), match.awayTeam.toLowerCase().trim()].join('|');
    if (!seen.has(key)) { seen.add(key); matches.push({ ...match, source: source.source, sourceFetchedAt: source.fetchedAt }); }
  }
  const report = {
    status: sources.every(source => source.status === 'failed') ? 'failed' : sources.some(source => source.status === 'failed') ? 'partial' : 'completed',
    fetchedAt: now().toISOString(),
    configuredSources: urls.length,
    successfulSources: sources.filter(source => source.status === 'completed').length,
    totalFetchedMatches: sources.reduce((n, source) => n + (source.matchCount ?? 0), 0),
    uniqueMatches: matches.length,
    sources: sources.map(({ matches: _matches, ...source }) => source),
    matches,
  };
  await mkdir(resolve(outputDir), { recursive: true });
  await writeFile(resolve(outputDir, 'flaster-report.json'), JSON.stringify(report, null, 2) + '\n');
  return report;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    const report = await runFlaster();
    console.log(JSON.stringify({ status: report.status, configuredSources: report.configuredSources ?? 0, successfulSources: report.successfulSources ?? 0, uniqueMatches: report.uniqueMatches ?? 0 }));
    if (report.status === 'failed') process.exitCode = 1;
  } catch (error) {
    console.error(error instanceof Error ? error.message : 'FLASTER failed.');
    process.exitCode = 1;
  }
}
