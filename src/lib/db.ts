import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";
import type { ChainCategory, IssuerBucket } from "./chains";
import type {
  ChainSupplyRow,
  DashboardSnapshot,
  IngestionRun,
  IssuerHistoryPoint,
  IssuerMixRow,
  TransferCostRow,
  TransferCostStatus,
} from "./schemas";
import { generateTakeaways } from "./transforms";

export const DEFAULT_DB_PATH = path.join(process.cwd(), "data", "snapshots.db");

export function resolveDbPath(overridePath?: string): string {
  return overridePath ?? process.env.SNAPSHOT_DB_PATH ?? DEFAULT_DB_PATH;
}

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS ingestion_runs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  started_at TEXT NOT NULL,
  completed_at TEXT NOT NULL,
  status TEXT NOT NULL,
  source_summary_json TEXT NOT NULL,
  total_supply_usd REAL NOT NULL,
  total_net_flow_30d_usd REAL NOT NULL,
  hhi REAL NOT NULL,
  chains_ok INTEGER NOT NULL,
  chains_total INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS chain_supply (
  run_id INTEGER NOT NULL REFERENCES ingestion_runs(id) ON DELETE CASCADE,
  chain_slug TEXT NOT NULL,
  chain_name TEXT NOT NULL,
  category TEXT NOT NULL,
  supply_usd REAL NOT NULL,
  supply_prev_7d_usd REAL NOT NULL,
  supply_prev_30d_usd REAL NOT NULL,
  net_flow_7d_usd REAL NOT NULL,
  net_flow_30d_usd REAL NOT NULL,
  flow_30d_pct REAL,
  share_of_total_pct REAL NOT NULL,
  dominant_issuer TEXT NOT NULL,
  dominant_issuer_share_pct REAL NOT NULL,
  PRIMARY KEY (run_id, chain_slug)
);

CREATE TABLE IF NOT EXISTS issuer_chain_mix (
  run_id INTEGER NOT NULL REFERENCES ingestion_runs(id) ON DELETE CASCADE,
  chain_slug TEXT NOT NULL,
  issuer_symbol TEXT NOT NULL,
  issuer_name TEXT NOT NULL,
  supply_usd REAL NOT NULL,
  chain_share_pct REAL NOT NULL,
  PRIMARY KEY (run_id, chain_slug, issuer_symbol)
);

CREATE TABLE IF NOT EXISTS transfer_costs (
  run_id INTEGER NOT NULL REFERENCES ingestion_runs(id) ON DELETE CASCADE,
  chain_slug TEXT NOT NULL,
  chain_name TEXT NOT NULL,
  native_symbol TEXT NOT NULL,
  native_price_usd REAL,
  gas_unit_label TEXT NOT NULL,
  gas_price_raw REAL,
  estimated_fee_usd REAL,
  cost_per_100_usd_bps REAL,
  rpc_source TEXT NOT NULL,
  latency_ms INTEGER,
  status TEXT NOT NULL,
  error_message TEXT,
  observed_at TEXT NOT NULL,
  PRIMARY KEY (run_id, chain_slug)
);

CREATE TABLE IF NOT EXISTS issuer_history (
  run_id INTEGER NOT NULL REFERENCES ingestion_runs(id) ON DELETE CASCADE,
  date TEXT NOT NULL,
  total_supply_usd REAL NOT NULL,
  usdt_usd REAL NOT NULL,
  usdc_usd REAL NOT NULL,
  usds_usd REAL NOT NULL,
  usde_usd REAL NOT NULL,
  other_usd REAL NOT NULL,
  hhi REAL NOT NULL,
  PRIMARY KEY (run_id, date)
);
`;

export function openWritableDb(dbPath = resolveDbPath()): Database.Database {
  const dir = path.dirname(dbPath);
  if (dir && dir !== "." && dbPath !== ":memory:") {
    fs.mkdirSync(dir, { recursive: true });
  }
  const db = new Database(dbPath);
  db.pragma("journal_mode = DELETE");
  db.pragma("foreign_keys = ON");
  db.exec(SCHEMA_SQL);
  return db;
}

export function openReadOnlyDb(dbPath = resolveDbPath()): Database.Database {
  return new Database(dbPath, { readonly: true, fileMustExist: true });
}

export interface SnapshotWriteInput {
  startedAt: string;
  completedAt: string;
  status: "ok" | "partial" | "failed";
  sourceSummary: IngestionRun["sourceSummary"];
  totalSupplyUsd: number;
  totalNetFlow30dUsd: number;
  hhi: number;
  chainsOk: number;
  chainsTotal: number;
  chains: ChainSupplyRow[];
  issuerMix: IssuerMixRow[];
  transferCosts: TransferCostRow[];
  issuerHistory: IssuerHistoryPoint[];
}

export function writeSnapshot(
  db: Database.Database,
  input: SnapshotWriteInput,
  retainRuns = 14
): number {
  const insertRun = db.prepare(`
    INSERT INTO ingestion_runs (
      started_at, completed_at, status, source_summary_json,
      total_supply_usd, total_net_flow_30d_usd, hhi, chains_ok, chains_total
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertChain = db.prepare(`
    INSERT INTO chain_supply (
      run_id, chain_slug, chain_name, category,
      supply_usd, supply_prev_7d_usd, supply_prev_30d_usd,
      net_flow_7d_usd, net_flow_30d_usd, flow_30d_pct,
      share_of_total_pct, dominant_issuer, dominant_issuer_share_pct
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertMix = db.prepare(`
    INSERT INTO issuer_chain_mix (
      run_id, chain_slug, issuer_symbol, issuer_name, supply_usd, chain_share_pct
    ) VALUES (?, ?, ?, ?, ?, ?)
  `);

  const insertCost = db.prepare(`
    INSERT INTO transfer_costs (
      run_id, chain_slug, chain_name, native_symbol, native_price_usd,
      gas_unit_label, gas_price_raw, estimated_fee_usd, cost_per_100_usd_bps,
      rpc_source, latency_ms, status, error_message, observed_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertHistory = db.prepare(`
    INSERT INTO issuer_history (
      run_id, date, total_supply_usd, usdt_usd, usdc_usd, usds_usd, usde_usd, other_usd, hhi
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const pruneOldRuns = db.prepare(`
    DELETE FROM ingestion_runs
    WHERE id NOT IN (
      SELECT id FROM ingestion_runs ORDER BY id DESC LIMIT ?
    )
  `);

  const runId = db.transaction(() => {
    const res = insertRun.run(
      input.startedAt,
      input.completedAt,
      input.status,
      JSON.stringify(input.sourceSummary),
      input.totalSupplyUsd,
      input.totalNetFlow30dUsd,
      input.hhi,
      input.chainsOk,
      input.chainsTotal
    );
    const id = Number(res.lastInsertRowid);

    for (const c of input.chains) {
      insertChain.run(
        id,
        c.chainSlug,
        c.chainName,
        c.category,
        c.supplyUsd,
        c.supplyPrev7dUsd,
        c.supplyPrev30dUsd,
        c.netFlow7dUsd,
        c.netFlow30dUsd,
        c.flow30dPct,
        c.shareOfTotalPct,
        c.dominantIssuer,
        c.dominantIssuerSharePct
      );
    }

    for (const m of input.issuerMix) {
      insertMix.run(
        id,
        m.chainSlug,
        m.issuerSymbol,
        m.issuerName,
        m.supplyUsd,
        m.chainSharePct
      );
    }

    for (const tc of input.transferCosts) {
      insertCost.run(
        id,
        tc.chainSlug,
        tc.chainName,
        tc.nativeSymbol,
        tc.nativePriceUsd,
        tc.gasUnitLabel,
        tc.gasPriceRaw,
        tc.estimatedFeeUsd,
        tc.costPer100UsdBps,
        tc.rpcSource,
        tc.latencyMs,
        tc.status,
        tc.errorMessage,
        tc.observedAt
      );
    }

    for (const h of input.issuerHistory) {
      insertHistory.run(
        id,
        h.date,
        h.totalSupplyUsd,
        h.usdtUsd,
        h.usdcUsd,
        h.usdsUsd,
        h.usdeUsd,
        h.otherUsd,
        h.hhi
      );
    }

    if (retainRuns > 0) {
      pruneOldRuns.run(retainRuns);
    }

    return id;
  })();

  if (retainRuns > 0) {
    db.exec("VACUUM");
  }

  return runId;
}

export function readPreviousTransferCosts(
  db: Database.Database
): Map<string, TransferCostRow> {
  const map = new Map<string, TransferCostRow>();
  const latest = db
    .prepare("SELECT id FROM ingestion_runs ORDER BY id DESC LIMIT 1")
    .get() as { id: number } | undefined;
  if (!latest) return map;

  const rows = db
    .prepare(
      `SELECT chain_slug, chain_name, native_symbol, native_price_usd,
              gas_unit_label, gas_price_raw, estimated_fee_usd, cost_per_100_usd_bps,
              rpc_source, latency_ms, status, error_message, observed_at
       FROM transfer_costs WHERE run_id = ?`
    )
    .all(latest.id) as Array<{
    chain_slug: string;
    chain_name: string;
    native_symbol: string;
    native_price_usd: number | null;
    gas_unit_label: string;
    gas_price_raw: number | null;
    estimated_fee_usd: number | null;
    cost_per_100_usd_bps: number | null;
    rpc_source: "custom" | "public";
    latency_ms: number | null;
    status: TransferCostStatus;
    error_message: string | null;
    observed_at: string;
  }>;

  for (const r of rows) {
    if (r.estimated_fee_usd !== null) {
      map.set(r.chain_slug, {
        chainSlug: r.chain_slug,
        chainName: r.chain_name,
        nativeSymbol: r.native_symbol,
        nativePriceUsd: r.native_price_usd,
        gasUnitLabel: r.gas_unit_label,
        gasPriceRaw: r.gas_price_raw,
        estimatedFeeUsd: r.estimated_fee_usd,
        costPer100UsdBps: r.cost_per_100_usd_bps,
        rpcSource: r.rpc_source,
        latencyMs: r.latency_ms,
        status: r.status,
        errorMessage: r.error_message,
        observedAt: r.observed_at,
      });
    }
  }
  return map;
}

export function readLatestSnapshotFromDb(
  db: Database.Database
): DashboardSnapshot | null {
  const runRow = db
    .prepare(
      `SELECT id, started_at, completed_at, status, source_summary_json,
              total_supply_usd, total_net_flow_30d_usd, hhi, chains_ok, chains_total
       FROM ingestion_runs ORDER BY id DESC LIMIT 1`
    )
    .get() as
    | {
        id: number;
        started_at: string;
        completed_at: string;
        status: "ok" | "partial" | "failed";
        source_summary_json: string;
        total_supply_usd: number;
        total_net_flow_30d_usd: number;
        hhi: number;
        chains_ok: number;
        chains_total: number;
      }
    | undefined;

  if (!runRow) return null;

  const run: IngestionRun = {
    id: runRow.id,
    startedAt: runRow.started_at,
    completedAt: runRow.completed_at,
    status: runRow.status,
    sourceSummary: JSON.parse(runRow.source_summary_json),
    totalSupplyUsd: runRow.total_supply_usd,
    totalNetFlow30dUsd: runRow.total_net_flow_30d_usd,
    hhi: runRow.hhi,
    chainsOk: runRow.chains_ok,
    chainsTotal: runRow.chains_total,
  };

  const chains = (
    db
      .prepare(
        `SELECT chain_slug, chain_name, category, supply_usd, supply_prev_7d_usd,
                supply_prev_30d_usd, net_flow_7d_usd, net_flow_30d_usd, flow_30d_pct,
                share_of_total_pct, dominant_issuer, dominant_issuer_share_pct
         FROM chain_supply WHERE run_id = ? ORDER BY supply_usd DESC`
      )
      .all(run.id) as Array<{
      chain_slug: string;
      chain_name: string;
      category: ChainCategory;
      supply_usd: number;
      supply_prev_7d_usd: number;
      supply_prev_30d_usd: number;
      net_flow_7d_usd: number;
      net_flow_30d_usd: number;
      flow_30d_pct: number | null;
      share_of_total_pct: number;
      dominant_issuer: IssuerBucket;
      dominant_issuer_share_pct: number;
    }>
  ).map((r) => ({
    chainSlug: r.chain_slug,
    chainName: r.chain_name,
    category: r.category,
    supplyUsd: r.supply_usd,
    supplyPrev7dUsd: r.supply_prev_7d_usd,
    supplyPrev30dUsd: r.supply_prev_30d_usd,
    netFlow7dUsd: r.net_flow_7d_usd,
    netFlow30dUsd: r.net_flow_30d_usd,
    flow30dPct: r.flow_30d_pct,
    shareOfTotalPct: r.share_of_total_pct,
    dominantIssuer: r.dominant_issuer,
    dominantIssuerSharePct: r.dominant_issuer_share_pct,
  }));

  const issuerMix = (
    db
      .prepare(
        `SELECT chain_slug, issuer_symbol, issuer_name, supply_usd, chain_share_pct
         FROM issuer_chain_mix WHERE run_id = ?`
      )
      .all(run.id) as Array<{
      chain_slug: string;
      issuer_symbol: IssuerBucket;
      issuer_name: string;
      supply_usd: number;
      chain_share_pct: number;
    }>
  ).map((r) => ({
    chainSlug: r.chain_slug,
    issuerSymbol: r.issuer_symbol,
    issuerName: r.issuer_name,
    supplyUsd: r.supply_usd,
    chainSharePct: r.chain_share_pct,
  }));

  const transferCosts = (
    db
      .prepare(
        `SELECT chain_slug, chain_name, native_symbol, native_price_usd,
                gas_unit_label, gas_price_raw, estimated_fee_usd, cost_per_100_usd_bps,
                rpc_source, latency_ms, status, error_message, observed_at
         FROM transfer_costs WHERE run_id = ?`
      )
      .all(run.id) as Array<{
      chain_slug: string;
      chain_name: string;
      native_symbol: string;
      native_price_usd: number | null;
      gas_unit_label: string;
      gas_price_raw: number | null;
      estimated_fee_usd: number | null;
      cost_per_100_usd_bps: number | null;
      rpc_source: "custom" | "public";
      latency_ms: number | null;
      status: TransferCostStatus;
      error_message: string | null;
      observed_at: string;
    }>
  ).map((r) => ({
    chainSlug: r.chain_slug,
    chainName: r.chain_name,
    nativeSymbol: r.native_symbol,
    nativePriceUsd: r.native_price_usd,
    gasUnitLabel: r.gas_unit_label,
    gasPriceRaw: r.gas_price_raw,
    estimatedFeeUsd: r.estimated_fee_usd,
    costPer100UsdBps: r.cost_per_100_usd_bps,
    rpcSource: r.rpc_source,
    latencyMs: r.latency_ms,
    status: r.status,
    errorMessage: r.error_message,
    observedAt: r.observed_at,
  }));

  const issuerHistory = (
    db
      .prepare(
        `SELECT date, total_supply_usd, usdt_usd, usdc_usd, usds_usd, usde_usd, other_usd, hhi
         FROM issuer_history WHERE run_id = ? ORDER BY date ASC`
      )
      .all(run.id) as Array<{
      date: string;
      total_supply_usd: number;
      usdt_usd: number;
      usdc_usd: number;
      usds_usd: number;
      usde_usd: number;
      other_usd: number;
      hhi: number;
    }>
  ).map((r) => ({
    date: r.date,
    totalSupplyUsd: r.total_supply_usd,
    usdtUsd: r.usdt_usd,
    usdcUsd: r.usdc_usd,
    usdsUsd: r.usds_usd,
    usdeUsd: r.usde_usd,
    otherUsd: r.other_usd,
    hhi: r.hhi,
  }));

  const base = {
    run,
    chains,
    issuerMix,
    transferCosts,
    issuerHistory,
  };

  return {
    ...base,
    takeaways: generateTakeaways(base),
  };
}

export function readLatestSnapshot(
  dbPath = resolveDbPath()
): DashboardSnapshot | null {
  if (!fs.existsSync(dbPath)) return null;
  const db = openReadOnlyDb(dbPath);
  try {
    return readLatestSnapshotFromDb(db);
  } finally {
    db.close();
  }
}
