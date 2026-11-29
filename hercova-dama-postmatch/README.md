# HERCOVA DAMA ♥ — post-match analysis

This is a separate Worker service for the post-match capability of the existing HERCOVA DAMA agent. It does not replace the existing chat Worker and must not be deployed over `zlatko-gemini-free`.

## What it does
- Accepts a pre-match 1/X/2 prediction and odds via authenticated `POST /v1/predictions`.
- A daily GitHub Actions schedule calls the Worker, which fetches finished fixtures from football-data.org for the last 7 days and updates only rows whose `football_data_id` matches.
- Calculates prediction accuracy and asks Gemini to summarize patterns from up to the latest 100 completed tracked matches. It hashes the analyzed dataset and skips duplicate daily AI reports when no results have changed.
- Stores reports in D1. No paid-provider fallback is implemented.

## Important limits
- A result can only be matched if its fixture ID is from football-data.org and the fixture is covered by the account's API plan. This does not automatically ingest all SportLife matches or all leagues.
- The system cannot calculate prediction accuracy until predictions are submitted before matches. Existing prediction history is not backfilled automatically.
- Gemini analysis is descriptive, not proof of causation and not a guarantee of future betting outcomes.
- The daily job may consume one Gemini call per run when completed rows exist. Gemini and football-data.org free-tier limits can change.
- Keep `ADMIN_TOKEN`, `FOOTBALL_DATA_TOKEN`, and `GEMINI_API_KEY` as Worker secrets. Never put them in frontend code or Git.

## Setup
1. Create a D1 database in Cloudflare named `hercova-dama-results`.
2. Apply `migrations/0001_init.sql` using Wrangler: `npx wrangler d1 execute hercova-dama-results --remote --file=migrations/0001_init.sql`.
3. Copy `wrangler.toml.example` to `wrangler.toml`, replace the database ID with the real D1 ID, and deploy from this directory with `npx wrangler deploy`.
4. Add secrets with `npx wrangler secret put ADMIN_TOKEN`, `FOOTBALL_DATA_TOKEN`, and `GEMINI_API_KEY`. Use a long random ADMIN_TOKEN.
5. Send each prediction before kickoff to `POST /v1/predictions` with JSON such as:
   `{"footballDataId":"123456","competition":"PL","kickoffUtc":"2026-11-29T18:00:00Z","homeTeam":"Home FC","awayTeam":"Away FC","odds1":2.1,"oddsX":3.2,"odds2":3.4,"prediction":"1","predictionNote":"..."}`
6. Check `GET /health`, then test `POST /v1/run-analysis` with the bearer token. Do not expose the admin token in a browser app.

## Endpoint authentication
All prediction writes, manual runs and reports require `Authorization: Bearer <ADMIN_TOKEN>`.

## Daily automation
The workflow `.github/workflows/hercova-dama-postmatch-smoke.yml` runs daily at 05:15 UTC and can also be started manually. Configure repository Actions secrets `HERCOVA_DAMA_WORKER_URL` (base URL of the deployed Worker) and `HERCOVA_DAMA_ADMIN_TOKEN` (same value as Worker secret `ADMIN_TOKEN`). GitHub Actions invokes `/v1/run-analysis`; Cloudflare Cron is intentionally not enabled to avoid duplicate runs.

## Deployment
This repository contains a Wrangler template, not a live Cloudflare deployment. The D1 ID and secrets are account-specific and cannot be safely inferred from GitHub.
