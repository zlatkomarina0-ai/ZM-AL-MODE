# AS HERC — Foundation

Status: foundation scaffold; not deployed and not yet connected to Gemini, Cloudflare storage, PARLAMENT, Copilot, or ChatGPT.

## Role
AS HERC is the background coordinator for the planned pipeline:

1. AS HERC — validate and route incoming work.
2. PARLAMENT 1 — Gemini API analysis (rate-limited by the actual project quota).
3. PARLAMENT 2 — Cloudflare Workers coordination/processing; Workers are compute, not an AI model.
4. Joint session — compare available reports from project Copilot and ChatGPT through explicitly configured integrations.

## Safety and correctness rules
- Never commit API keys or tokens. Store secrets as Cloudflare Worker secrets.
- Do not treat multiple API keys in one Google Cloud project as multiplied quota.
- Apply rate limits and stop safely on HTTP 429 / quota errors.
- Every task and result must have a stable ID, timestamp, source, status, and error field.
- Do not make betting decisions automatically; outputs are analysis, not guarantees.
- No data persistence or background processing is claimed until a storage/queue and scheduled trigger are configured and tested.

## First implementation milestone
Deploy a minimal Worker with a health endpoint, then add authenticated job intake, persistent queue/storage, Gemini adapter, and report handoff in separate tested steps.
