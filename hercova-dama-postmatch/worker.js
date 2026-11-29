const MODEL = 'gemini-3.1-flash-lite';
const FOOTBALL_API = 'https://api.football-data.org/v4';

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' }
  });
}
function authorized(request, env) {
  const auth = request.headers.get('Authorization') || '';
  return Boolean(env.ADMIN_TOKEN && auth === `Bearer ${env.ADMIN_TOKEN}`);
}
function validOdds(v) { return v === null || v === undefined || (typeof v === 'number' && Number.isFinite(v) && v >= 1 && v <= 1000); }
function outcome(home, away) {
  if (!Number.isInteger(home) || !Number.isInteger(away)) return null;
  return home > away ? '1' : home < away ? '2' : 'X';
}
async function gemini(env, prompt) {
  if (!env.GEMINI_API_KEY) return { skipped: true, reason: 'GEMINI_API_KEY is not configured' };
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${encodeURIComponent(env.GEMINI_API_KEY)}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: 'Ти си аналитичар на фудбалски прогнози. Анализирај само дадените податоци. Не измислувај причини, статистики или факти. Разликувај корелација од причинско-последична врска. Не давај гаранции за идни исходи. Одговори на македонски.' }] },
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0.2, maxOutputTokens: 1200 }
    }),
    signal: AbortSignal.timeout(25000)
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Gemini HTTP ${res.status}`);
  const text = (data.candidates?.[0]?.content?.parts || []).map(p => p.text || '').join('').trim();
  if (!text) throw new Error('Gemini returned no analysis');
  return { text };
}
async function updateResults(env) {
  if (!env.DB) throw new Error('D1 binding DB is missing');
  if (!env.FOOTBALL_DATA_TOKEN) throw new Error('FOOTBALL_DATA_TOKEN is missing');
  const now = new Date();
  const from = new Date(now.getTime() - 7 * 86400000).toISOString().slice(0, 10);
  const to = now.toISOString().slice(0, 10);
  const api = await fetch(`${FOOTBALL_API}/matches?dateFrom=${from}&dateTo=${to}&status=FINISHED`, {
    headers: { 'X-Auth-Token': env.FOOTBALL_DATA_TOKEN },
    signal: AbortSignal.timeout(20000)
  });
  const payload = await api.json().catch(() => ({}));
  if (!api.ok) throw new Error(`football-data.org HTTP ${api.status}`);
  let updated = 0;
  for (const m of (payload.matches || [])) {
    const home = m.score?.fullTime?.home;
    const away = m.score?.fullTime?.away;
    if (!Number.isInteger(home) || !Number.isInteger(away)) continue;
    const result = outcome(home, away);
    const r = await env.DB.prepare(`
      UPDATE mecevi
      SET actual_home_goals = ?, actual_away_goals = ?, actual_result = ?,
          prediction_correct = CASE WHEN prediction = ? THEN 1 ELSE 0 END,
          result_updated_at = CURRENT_TIMESTAMP
      WHERE football_data_id = ? AND actual_result IS NULL
    `).bind(home, away, result, result, String(m.id)).run();
    updated += r.meta?.changes || 0;
  }
  return { updated, checkedFixtures: (payload.matches || []).length, dateFrom: from, dateTo: to };
}
async function analyzeHistory(env) {
  const rows = await env.DB.prepare(`
    SELECT competition, home_team, away_team, odds_1, odds_x, odds_2,
           prediction, actual_result, prediction_correct, actual_home_goals, actual_away_goals,
           kickoff_utc
    FROM mecevi
    WHERE actual_result IS NOT NULL
    ORDER BY kickoff_utc DESC LIMIT 100
  `).all();
  if (!rows.results?.length) return { skipped: true, reason: 'No completed tracked matches yet' };
  const n = rows.results.length;
  const correct = rows.results.filter(x => x.prediction_correct === 1).length;
  const accuracyPercent = Math.round(correct / n * 1000) / 10;
  const dataSignature = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(rows.results))))]
    .map(byte => byte.toString(16).padStart(2, '0')).join('');
  const previous = await env.DB.prepare('SELECT data_signature FROM hercova_analizi ORDER BY id DESC LIMIT 1').first();
  if (previous?.data_signature === dataSignature) {
    return { skipped: true, reason: 'No new result data since the last report', matchesAnalyzed: n, correct, accuracyPercent };
  }
  const summary = { matchesAnalyzed: n, correct, accuracyPercent, matches: rows.results };
  const prompt = 'Анализирај ги овие историски прогнози и резултати. Извлечи најмногу 5 внимателни обрасци, ограничувања на примерокот и практични проверки за подобрување. Не тврди дека коефициентите или исходите докажуваат причинска врска. Не создавај податоци. Врати структуриран извештај со: резиме, забележани обрасци, ризици/ограничувања, следни проверки.\\n\\nПОДАТОЦИ:\\n' + JSON.stringify(summary);
  const analysis = await gemini(env, prompt);
  if (analysis.text) {
    await env.DB.prepare('INSERT INTO hercova_analizi (period_end, matches_analyzed, correct_predictions, accuracy_percent, data_signature, report) VALUES (?, ?, ?, ?, ?, ?)')
      .bind(new Date().toISOString(), n, correct, accuracyPercent, dataSignature, analysis.text).run();
  }
  return { matchesAnalyzed: n, correct, accuracyPercent, analysis: analysis.text || null, skipped: analysis.skipped || false };
}
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === 'GET' && url.pathname === '/health') {
      return json({ ok: true, service: 'hercova-dama-postmatch', d1Configured: Boolean(env.DB), footballDataConfigured: Boolean(env.FOOTBALL_DATA_TOKEN), geminiConfigured: Boolean(env.GEMINI_API_KEY) });
    }
    if (request.method === 'POST' && url.pathname === '/v1/predictions') {
      if (!authorized(request, env)) return json({ ok: false, error: 'Unauthorized' }, 401);
      if (Number(request.headers.get('Content-Length') || 0) > 8192) return json({ ok: false, error: 'Request too large' }, 413);
      let raw;
      try { raw = await request.text(); } catch { return json({ ok: false, error: 'Could not read request' }, 400); }
      if (new TextEncoder().encode(raw).byteLength > 8192) return json({ ok: false, error: 'Request too large' }, 413);
      let b;
      try { b = JSON.parse(raw); } catch { return json({ ok: false, error: 'Invalid JSON' }, 400); }
      if (!b || !/^[0-9]{1,30}$/.test(String(b.footballDataId || '')) ||
          typeof b.homeTeam !== 'string' || !b.homeTeam.trim() || b.homeTeam.length > 100 ||
          typeof b.awayTeam !== 'string' || !b.awayTeam.trim() || b.awayTeam.length > 100 ||
          !['1', 'X', '2'].includes(b.prediction) ||
          !validOdds(b.odds1) || !validOdds(b.oddsX) || !validOdds(b.odds2) ||
          typeof b.kickoffUtc !== 'string' || !Number.isFinite(Date.parse(b.kickoffUtc))) {
        return json({ ok: false, error: 'Required: numeric footballDataId, homeTeam, awayTeam, kickoffUtc, prediction (1/X/2); odds must be numeric 1–1000 or null.' }, 400);
      }
      try {
        await env.DB.prepare(`
          INSERT INTO mecevi (football_data_id, competition, kickoff_utc, home_team, away_team, odds_1, odds_x, odds_2, prediction, prediction_note)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(football_data_id) DO UPDATE SET
            competition=excluded.competition, kickoff_utc=excluded.kickoff_utc,
            home_team=excluded.home_team, away_team=excluded.away_team,
            odds_1=excluded.odds_1, odds_x=excluded.odds_x, odds_2=excluded.odds_2,
            prediction=excluded.prediction, prediction_note=excluded.prediction_note
          WHERE mecevi.actual_result IS NULL
        `).bind(String(b.footballDataId), String(b.competition || '').slice(0, 80), new Date(b.kickoffUtc).toISOString(),
          b.homeTeam.trim(), b.awayTeam.trim(), b.odds1 ?? null, b.oddsX ?? null, b.odds2 ?? null,
          b.prediction, typeof b.predictionNote === 'string' ? b.predictionNote.slice(0, 2000) : null).run();
        return json({ ok: true, footballDataId: String(b.footballDataId) }, 201);
      } catch (e) { return json({ ok: false, error: 'Database write failed', detail: String(e.message || e) }, 500); }
    }
    if (request.method === 'POST' && url.pathname === '/v1/run-analysis') {
      if (!authorized(request, env)) return json({ ok: false, error: 'Unauthorized' }, 401);
      try {
        const results = await updateResults(env);
        const analysis = await analyzeHistory(env);
        return json({ ok: true, results, analysis });
      } catch (e) { return json({ ok: false, error: String(e.message || e) }, 502); }
    }
    if (request.method === 'GET' && url.pathname === '/v1/summary') {
      if (!authorized(request, env)) return json({ ok: false, error: 'Unauthorized' }, 401);
      const rows = await env.DB.prepare('SELECT period_end, matches_analyzed, correct_predictions, accuracy_percent, report FROM hercova_analizi ORDER BY id DESC LIMIT 10').all();
      return json({ ok: true, reports: rows.results || [] });
    }
    return json({ ok: false, error: 'Not found' }, 404);
  }
};
