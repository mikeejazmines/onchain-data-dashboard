# onchain-data-dashboard (Stablecoin Rails)

[![CI](https://github.com/mikeejazmines/onchain-data-dashboard/actions/workflows/ci.yml/badge.svg)](https://github.com/mikeejazmines/onchain-data-dashboard/actions/workflows/ci.yml)
[![Daily Snapshot](https://github.com/mikeejazmines/onchain-data-dashboard/actions/workflows/snapshot.yml/badge.svg)](https://github.com/mikeejazmines/onchain-data-dashboard/actions/workflows/snapshot.yml)
[![Live Demo](https://img.shields.io/badge/demo-vercel-11161D.svg)](https://onchain-data-dashboard.vercel.app)
[![License: MIT](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE)

**Live demo:** [onchain-data-dashboard.vercel.app](https://onchain-data-dashboard.vercel.app) ([`/api/health`](https://onchain-data-dashboard.vercel.app/api/health) · [`/api/snapshot`](https://onchain-data-dashboard.vercel.app/api/snapshot))

A read-only **Stablecoin Rails** analytics dashboard and scheduled SQLite ETL pipeline tracking multi-chain USD stablecoin supply, 30-day net flows, chain-by-issuer specialization, live RPC transfer economics, and issuer concentration (Herfindahl-Hirschman Index) across 10 major settlement networks.

Framed strictly as **data and systems engineering** (schema validation, multi-protocol RPC ingestion, relational snapshot storage, fault isolation, and tested analytics transforms), not trading or price speculation.

## What the dashboard answers

1. **Supply stock vs. 30-day net flows**: Where circulating USD stablecoins currently sit vs. which rails actually gained or lost capital over the last 7 and 30 days (filterable by L1, EVM L2, and Alt-VM).
2. **Chain by issuer specialization**: How sharply issuer composition splits by settlement rail (for example, Tron heavily concentrated in USDT vs. Base and Sui heavily weighted toward USDC vs. Ethereum diversified across USDT, USDC, Sky DAI/USDS, and USDe).
3. **Cost to send $100 across rails**: Live transfer fee estimates across four distinct blockchain RPC protocols (EVM JSON-RPC, Solana JSON-RPC, Tron HTTP chain parameters, and Sui GraphQL), toggleable between log and linear scales and USD vs. basis points.
4. **90-day issuer market share and concentration (HHI)**: Daily stacked issuer composition paired with a synchronized Herfindahl-Hirschman Index series against the 2,500 DOJ/FTC high-concentration benchmark.
5. **Pipeline observability**: Collapsible Methodology and Pipeline Health drawer plus read-only JSON endpoints (`GET /api/snapshot`, `GET /api/health`) exposing run telemetry, per-rail RPC latency, and stale/error states.

## Architecture

```mermaid
flowchart LR
    LLAMA[DeFiLlama Public API<br/>Supply, 90d History, Spot Prices] --> ETL[Scheduled ETL CLI<br/>scripts/snapshot.ts]
    RPC[10-Chain Multi-Protocol RPCs<br/>EVM, Solana, Tron, Sui<br/>Public fallback or RPC_URL_*] --> ETL
    ETL --> ZOD[Zod Schema Validation<br/>& Pure Transforms]
    ZOD --> DB[(Relational SQLite<br/>data/snapshots.db)]
    CRON[GitHub Actions Daily Cron<br/>06:00 UTC] -. triggers .-> ETL
    DB -- read-only --> NEXT[Next.js App Router<br/>Server Components & API Routes]
    NEXT --> UI[Editorial Analytics Dashboard]
```

### Relational SQLite schema (`data/snapshots.db`)

- `ingestion_runs`: Run metadata, completion UTC timestamp, status (`ok` | `partial` | `failed`), duration, total tracked supply, 30-day net flow, and HHI.
- `chain_supply`: Per-rail circulating supply, 7d/30d prior supply, net flows, share of total supply, and lead issuer.
- `issuer_chain_mix`: Normalized `chain x issuer` breakdown (`USDT`, `USDC`, `DAI/USDS`, `USDe`, `Other`).
- `transfer_costs`: Per-rail RPC gas snapshot, native price, estimated USD transfer fee, basis points per $100, latency, source (`public` | `custom`), and status (`ok` | `stale` | `error`).
- `issuer_history`: 90-day daily issuer supply series and computed daily HHI.

SQLite is written atomically in `journal_mode = DELETE` (retaining the 14 most recent runs and vacuuming) so `data/snapshots.db` stays a single self-contained file that Next.js opens strictly read-only (`{ readonly: true }`) on serverless deployments like Vercel.

### Multi-protocol RPC adapters

| Protocol | Chains | Live method | Transfer cost model |
| :--- | :--- | :--- | :--- |
| EVM JSON-RPC | Ethereum, BNB Chain, Base, Arbitrum, Polygon, Avalanche, OP Mainnet | `eth_gasPrice` | Standard ERC-20 transfer (`65,000` gas) |
| Solana JSON-RPC | Solana | `getRecentPrioritizationFees` | `5,000` lamports base + median priority fee over `50,000` CU |
| Tron HTTP Wallet API | Tron | `/wallet/getchainparameters` | Unstaked TRC-20 burn (`65,000` energy + `345` bandwidth) |
| Sui GraphQL | Sui | `epoch { referenceGasPrice }` | `2,000` computation units + net storage rebate |

If a single rail's RPC times out or rate-limits, the pipeline preserves that rail's prior snapshot fee as `status = "stale"` (or records `status = "error"` with redacted URLs if no prior snapshot exists) instead of failing the run.

## Local setup

Works out of the box with zero API keys using public DeFiLlama and public RPC fallbacks:

```bash
git clone https://github.com/mikeejazmines/onchain-data-dashboard.git
cd onchain-data-dashboard
npm install
npm run dev
```

Open `http://localhost:3000`. The repository includes a verified `data/snapshots.db` snapshot so the app runs immediately.

### Refresh the live snapshot

```bash
npm run snapshot
npm run snapshot:verify
```

To use private RPC providers (Alchemy, Infura, Helius, QuickNode, etc.) instead of public fallbacks, copy `.env.example` to `.env.local` and set any `RPC_URL_<CHAIN>` variable. Never commit `.env` files.

## Verification & tests

All Vitest tests run 100% offline with injected mock `fetch` transports and temporary SQLite databases:

```bash
npm run typecheck
npm run test:cov
npm run snapshot:verify
npm run build
```

See [`AGENTS.md`](AGENTS.md) for architecture invariants and maintenance tasks.

## License

[MIT](LICENSE)
