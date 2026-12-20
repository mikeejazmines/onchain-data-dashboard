# AGENTS.md

Guide for AI coding agents (and humans) working on **onchain-data-dashboard** (**Stablecoin Rails**).

## What this repo is

A read-only Next.js + TypeScript analytics dashboard and scheduled SQLite ETL pipeline tracking multi-chain USD stablecoin supply, 30-day net flows, chain-by-issuer specialization, live RPC transfer economics, and issuer concentration (HHI) across 10 settlement rails.

## Core invariants (do not break)

1. **Read-only web serving.** The Next.js app and API routes (`/api/snapshot`, `/api/health`) must open `data/snapshots.db` strictly read-only (`openReadOnlyDb`). Never write to SQLite during an HTTP request (Vercel serverless filesystems are read-only at runtime).
2. **Self-contained SQLite file.** `openWritableDb` must keep `PRAGMA journal_mode = DELETE;` so `data/snapshots.db` never depends on `-wal` or `-shm` sidecar files when committed or deployed.
3. **Zero required API keys.** `npm run snapshot` must run out of the box against public DeFiLlama and public chain RPC fallbacks. Optional private endpoints are read exclusively from `process.env.RPC_URL_*` and must never be committed or logged in error messages (`sanitizeErrorMessage` redacts URLs).
4. **Offline, deterministic tests.** Every test in `tests/` must run completely offline using injected `fetchFn`, `sleepFn`, and temporary SQLite paths. Never hit the network inside `npm test`.
5. **Validate all external payloads with Zod.** All upstream DeFiLlama and RPC JSON responses must pass `src/lib/schemas.ts` parsers before entering transforms or SQLite.
6. **Per-rail fault isolation.** If one chain's RPC fails or times out, `probeRailTransferCost` must fall back to the prior snapshot (`status = 'stale'`) or record `status = 'error'` without crashing the full snapshot run.
7. **Editorial analytics UI discipline.** Keep the UI light, high-contrast, tabular-numeric, and free of decorative gradients, glassmorphism, emojis, or nested cards.

## Repository map

| Path | Role |
| :--- | :--- |
| `src/lib/chains.ts` | Canonical config for the 10 tracked rails, DeFiLlama names, RPC protocols, and gas assumptions |
| `src/lib/schemas.ts` | Zod schemas for upstream APIs/RPCs and internal typed domain models |
| `src/lib/transforms.ts` | Pure, unit-tested analytics transforms (net flows, issuer mix, HHI, multi-protocol transfer fees, takeaways) |
| `src/lib/http.ts` | Resilient `fetchJson` with timeouts and retryable status backoff |
| `src/lib/db.ts` | Relational SQLite schema, atomic writer (`writeSnapshot`), and read-only reader (`readLatestSnapshot`) |
| `src/lib/ingest.ts` | End-to-end ETL pipeline orchestrator (`runSnapshotIngestion`, `probeRailTransferCost`) |
| `src/lib/format.ts` | Tabular currency, percentage, fee, basis-point, and UTC timestamp formatters |
| `src/app/page.tsx` | Server Component loading the latest SQLite snapshot into `DashboardClient` |
| `src/app/api/snapshot/route.ts` | Read-only JSON endpoint returning the latest `DashboardSnapshot` |
| `src/app/api/health/route.ts` | Read-only JSON endpoint returning run telemetry and per-rail RPC health |
| `src/components/*` | Editorial dashboard shell, 4 interactive charts, segmented controls, and collapsible Methodology drawer |
| `scripts/snapshot.ts` | CLI runner (`npm run snapshot`) for local and GitHub Actions scheduled pulls |
| `scripts/verify-db.ts` | Offline SQLite integrity checker (`npm run snapshot:verify`) |
| `data/snapshots.db` | Committed relational SQLite snapshot bundled for read-only production serving |
| `tests/*.test.ts` | Offline Vitest suite covering transforms, SQLite I/O, HTTP retries, and ETL fault handling |
| `.github/workflows/ci.yml` | CI matrix (Node 20 & 22): typecheck, tests with coverage, DB verify, Next.js build |
| `.github/workflows/snapshot.yml` | Daily UTC cron refreshing `data/snapshots.db` and committing updates to `main` |

## Common tasks

### Add a new settlement rail
1. Add the rail entry to `TRACKED_CHAINS` in `src/lib/chains.ts` (verify exact `llamaName` against `https://stablecoins.llama.fi/stablecoins?includePrices=true`).
2. Add its env var name to `.env.example` and `.github/workflows/snapshot.yml`.
3. If the rail uses a new RPC protocol, add its Zod schema in `src/lib/schemas.ts`, fee formula in `src/lib/transforms.ts`, probe handler in `src/lib/ingest.ts`, and unit tests in `tests/transforms.test.ts` and `tests/ingest.test.ts`.
4. Run `npm run snapshot && npm run snapshot:verify`.

### Refresh the bundled SQLite snapshot
```bash
npm run snapshot
npm run snapshot:verify
```

## Verification checklist

Run all of these before committing:

```bash
npm run typecheck
npm run test:cov
npm run snapshot:verify
npm run build
```
