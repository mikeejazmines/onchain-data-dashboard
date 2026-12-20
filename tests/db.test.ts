import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  openReadOnlyDb,
  openWritableDb,
  readLatestSnapshot,
  readPreviousTransferCosts,
  writeSnapshot,
  type SnapshotWriteInput,
} from "@/lib/db";

const tempDirs: string[] = [];

function makeTempDbPath(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "stablecoin-rails-test-"));
  tempDirs.push(dir);
  return path.join(dir, "snapshots.db");
}

function sampleWriteInput(overrides?: Partial<SnapshotWriteInput>): SnapshotWriteInput {
  return {
    startedAt: "2026-12-20T00:00:00.000Z",
    completedAt: "2026-12-20T00:00:04.000Z",
    status: "ok",
    sourceSummary: {
      stablecoinAssetCount: 450,
      historyDays: 2,
      rpcOkCount: 1,
      rpcStaleCount: 0,
      rpcErrorCount: 0,
      durationMs: 4000,
      notes: [],
    },
    totalSupplyUsd: 100_000_000_000,
    totalNetFlow30dUsd: 2_500_000_000,
    hhi: 4800,
    chainsOk: 1,
    chainsTotal: 1,
    chains: [
      {
        chainSlug: "ethereum",
        chainName: "Ethereum",
        category: "L1",
        supplyUsd: 100_000_000_000,
        supplyPrev7dUsd: 99_000_000_000,
        supplyPrev30dUsd: 97_500_000_000,
        netFlow7dUsd: 1_000_000_000,
        netFlow30dUsd: 2_500_000_000,
        flow30dPct: 2.56,
        shareOfTotalPct: 100,
        dominantIssuer: "USDT",
        dominantIssuerSharePct: 60,
      },
    ],
    issuerMix: [
      {
        chainSlug: "ethereum",
        issuerSymbol: "USDT",
        issuerName: "Tether (USDT)",
        supplyUsd: 60_000_000_000,
        chainSharePct: 60,
      },
      {
        chainSlug: "ethereum",
        issuerSymbol: "USDC",
        issuerName: "Circle (USDC)",
        supplyUsd: 40_000_000_000,
        chainSharePct: 40,
      },
    ],
    transferCosts: [
      {
        chainSlug: "ethereum",
        chainName: "Ethereum",
        nativeSymbol: "ETH",
        nativePriceUsd: 2000,
        gasUnitLabel: "gwei",
        gasPriceRaw: 1.5,
        estimatedFeeUsd: 0.195,
        costPer100UsdBps: 19.5,
        rpcSource: "public",
        latencyMs: 140,
        status: "ok",
        errorMessage: null,
        observedAt: "2026-12-20T00:00:04.000Z",
      },
    ],
    issuerHistory: [
      {
        date: "2026-12-19",
        totalSupplyUsd: 99_000_000_000,
        usdtUsd: 59_400_000_000,
        usdcUsd: 39_600_000_000,
        usdsUsd: 0,
        usdeUsd: 0,
        otherUsd: 0,
        hhi: 5200,
      },
      {
        date: "2026-12-20",
        totalSupplyUsd: 100_000_000_000,
        usdtUsd: 60_000_000_000,
        usdcUsd: 40_000_000_000,
        usdsUsd: 0,
        usdeUsd: 0,
        otherUsd: 0,
        hhi: 5200,
      },
    ],
    ...overrides,
  };
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe("SQLite snapshot storage", () => {
  it("writes and reads snapshots cleanly in read-only mode", () => {
    const dbPath = makeTempDbPath();
    const wdb = openWritableDb(dbPath);
    const runId = writeSnapshot(wdb, sampleWriteInput());
    wdb.close();

    expect(runId).toBe(1);

    const snapshot = readLatestSnapshot(dbPath);
    expect(snapshot).not.toBeNull();
    expect(snapshot!.run.id).toBe(1);
    expect(snapshot!.chains).toHaveLength(1);
    expect(snapshot!.issuerMix).toHaveLength(2);
    expect(snapshot!.transferCosts[0].estimatedFeeUsd).toBeCloseTo(0.195, 6);
    expect(snapshot!.issuerHistory).toHaveLength(2);
    expect(snapshot!.takeaways).toHaveLength(3);

    // Ensure read-only handle rejects writes
    const rdb = openReadOnlyDb(dbPath);
    expect(() => rdb.exec("DELETE FROM ingestion_runs")).toThrow();
    rdb.close();
  });

  it("prunes older runs beyond retainRuns and retrieves prior transfer costs", () => {
    const dbPath = makeTempDbPath();
    const wdb = openWritableDb(dbPath);
    writeSnapshot(wdb, sampleWriteInput({ totalSupplyUsd: 100 }), 2);
    writeSnapshot(wdb, sampleWriteInput({ totalSupplyUsd: 200 }), 2);
    writeSnapshot(wdb, sampleWriteInput({ totalSupplyUsd: 300 }), 2);

    const countRow = wdb
      .prepare("SELECT COUNT(*) as c FROM ingestion_runs")
      .get() as { c: number };
    expect(countRow.c).toBe(2);

    const prev = readPreviousTransferCosts(wdb);
    expect(prev.get("ethereum")?.estimatedFeeUsd).toBeCloseTo(0.195, 6);
    wdb.close();

    const latest = readLatestSnapshot(dbPath);
    expect(latest?.run.totalSupplyUsd).toBe(300);
  });

  it("returns null when the database file does not exist", () => {
    const missing = path.join(os.tmpdir(), "non-existent-stablecoin-rails.db");
    expect(readLatestSnapshot(missing)).toBeNull();
  });
});
