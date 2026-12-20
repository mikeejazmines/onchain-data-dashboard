import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { TRACKED_CHAINS } from "@/lib/chains";
import { readLatestSnapshot } from "@/lib/db";
import { probeRailTransferCost, runSnapshotIngestion } from "@/lib/ingest";

const tempDirs: string[] = [];

function makeTempDbPath(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "stablecoin-ingest-test-"));
  tempDirs.push(dir);
  return path.join(dir, "snapshots.db");
}

function jsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { "content-type": "application/json" },
  });
}

afterEach(() => {
  while (tempDirs.length > 0) {
    fs.rmSync(tempDirs.pop()!, { recursive: true, force: true });
  }
});

describe("probeRailTransferCost", () => {
  const ethChain = TRACKED_CHAINS.find((c) => c.slug === "ethereum")!;

  it("prefers custom RPC_URL_* env var when provided and healthy", async () => {
    const calledUrls: string[] = [];
    const mockFetch: typeof fetch = async (input) => {
      const url = String(input);
      calledUrls.push(url);
      return jsonResponse({ jsonrpc: "2.0", id: 1, result: "0x3b9aca00" }); // 1 gwei
    };

    const row = await probeRailTransferCost(ethChain, 2000, undefined, {
      env: { RPC_URL_ETHEREUM: "https://private-rpc.example/v2/secret-key" },
      fetchFn: mockFetch,
      sleepFn: async () => {},
      nowIso: "2026-12-20T00:00:00.000Z",
    });

    expect(calledUrls[0]).toBe("https://private-rpc.example/v2/secret-key");
    expect(row.status).toBe("ok");
    expect(row.rpcSource).toBe("custom");
    expect(row.gasPriceRaw).toBeCloseTo(1, 6);
    expect(row.estimatedFeeUsd).toBeCloseTo(0.13, 6);
  });

  it("falls back to public RPC when custom RPC fails", async () => {
    const mockFetch: typeof fetch = async (input) => {
      const url = String(input);
      if (url.includes("private-rpc.example")) {
        return jsonResponse({ error: "unauthorized" }, 401);
      }
      return jsonResponse({ jsonrpc: "2.0", id: 1, result: "0x77359400" }); // 2 gwei
    };

    const row = await probeRailTransferCost(ethChain, 2000, undefined, {
      env: { RPC_URL_ETHEREUM: "https://private-rpc.example/v2/secret-key" },
      fetchFn: mockFetch,
      sleepFn: async () => {},
      nowIso: "2026-12-20T00:00:00.000Z",
    });

    expect(row.status).toBe("ok");
    expect(row.rpcSource).toBe("public");
    expect(row.gasPriceRaw).toBeCloseTo(2, 6);
  });

  it("serves stale prior snapshot and redacts URLs when all RPCs fail", async () => {
    const mockFetch: typeof fetch = async () => {
      throw new Error("Connection refused to https://secret-key.rpc.example/v2/abc");
    };

    const prior = {
      chainSlug: "ethereum",
      chainName: "Ethereum",
      nativeSymbol: "ETH",
      nativePriceUsd: 2000,
      gasUnitLabel: "gwei",
      gasPriceRaw: 1.5,
      estimatedFeeUsd: 0.195,
      costPer100UsdBps: 19.5,
      rpcSource: "public" as const,
      latencyMs: 120,
      status: "ok" as const,
      errorMessage: null,
      observedAt: "2026-12-19T00:00:00.000Z",
    };

    const staleRow = await probeRailTransferCost(ethChain, 2000, prior, {
      env: {},
      fetchFn: mockFetch,
      sleepFn: async () => {},
      nowIso: "2026-12-20T00:00:00.000Z",
    });

    expect(staleRow.status).toBe("stale");
    expect(staleRow.estimatedFeeUsd).toBeCloseTo(0.195, 6);
    expect(staleRow.errorMessage).toContain("[redacted-url]");
    expect(staleRow.errorMessage).not.toContain("secret-key");

    const errorRow = await probeRailTransferCost(ethChain, 2000, undefined, {
      env: {},
      fetchFn: mockFetch,
      sleepFn: async () => {},
      nowIso: "2026-12-20T00:00:00.000Z",
    });
    expect(errorRow.status).toBe("error");
    expect(errorRow.estimatedFeeUsd).toBeNull();
  });
});

describe("runSnapshotIngestion end-to-end offline", () => {
  it("ingests all 10 rails across 4 protocols and degrades gracefully on one broken rail", async () => {
    const dbPath = makeTempDbPath();
    const day1 = Date.UTC(2026, 11, 19) / 1000;
    const day2 = Date.UTC(2026, 11, 20) / 1000;

    const mockFetch: typeof fetch = async (input) => {
      const url = String(input);

      if (url.includes("/stablecoins?includePrices=true")) {
        return jsonResponse({
          peggedAssets: [
            {
              id: "1",
              name: "Tether",
              symbol: "USDT",
              pegType: "peggedUSD",
              chainCirculating: {
                Ethereum: {
                  current: { peggedUSD: 65e9 },
                  circulatingPrevWeek: { peggedUSD: 64e9 },
                  circulatingPrevMonth: { peggedUSD: 62e9 },
                },
                Tron: {
                  current: { peggedUSD: 88e9 },
                  circulatingPrevWeek: { peggedUSD: 87e9 },
                  circulatingPrevMonth: { peggedUSD: 84e9 },
                },
              },
            },
            {
              id: "2",
              name: "USD Coin",
              symbol: "USDC",
              pegType: "peggedUSD",
              chainCirculating: {
                Ethereum: {
                  current: { peggedUSD: 35e9 },
                  circulatingPrevWeek: { peggedUSD: 34e9 },
                  circulatingPrevMonth: { peggedUSD: 33e9 },
                },
                Base: {
                  current: { peggedUSD: 5e9 },
                  circulatingPrevWeek: { peggedUSD: 4.5e9 },
                  circulatingPrevMonth: { peggedUSD: 4e9 },
                },
              },
            },
          ],
        });
      }

      if (url.includes("/stablecoincharts/all")) {
        return jsonResponse([
          { date: day1, totalCirculatingUSD: { peggedUSD: 250e9 } },
          { date: day2, totalCirculatingUSD: { peggedUSD: 255e9 } },
        ]);
      }

      if (url.includes("/stablecoin/")) {
        const id = url.split("/").pop() ?? "1";
        const amounts: Record<string, number> = {
          "1": 153e9,
          "2": 68e9,
          "5": 3.5e9,
          "209": 4.5e9,
          "146": 4.8e9,
        };
        const amt = amounts[id] ?? 0;
        return jsonResponse({
          id,
          symbol: id === "1" ? "USDT" : "USDC",
          tokens: [
            { date: day1, circulating: { peggedUSD: amt * 0.99 } },
            { date: day2, circulating: { peggedUSD: amt } },
          ],
        });
      }

      if (url.includes("coins.llama.fi/prices/current")) {
        return jsonResponse({
          coins: {
            "coingecko:ethereum": { price: 2000 },
            "coingecko:tron": { price: 0.28 },
            "coingecko:binancecoin": { price: 450 },
            "coingecko:solana": { price: 60 },
            "coingecko:polygon-ecosystem-token": { price: 0.06 },
            "coingecko:avalanche-2": { price: 6 },
            "coingecko:sui": { price: 0.6 },
          },
        });
      }

      // Break Polygon intentionally to verify partial status & resilience
      if (url.includes("polygon") || url.includes("matic")) {
        return jsonResponse({ error: "rate limited" }, 429);
      }
      if (url.includes("solana")) {
        return jsonResponse({
          result: [
            { slot: 1, prioritizationFee: 1000 },
            { slot: 2, prioritizationFee: 3000 },
          ],
        });
      }
      if (url.includes("trongrid")) {
        return jsonResponse({
          chainParameter: [
            { key: "getEnergyFee", value: 100 },
            { key: "getTransactionFee", value: 1000 },
          ],
        });
      }
      if (url.includes("sui")) {
        return jsonResponse({
          data: { epoch: { referenceGasPrice: "100" } },
        });
      }

      // Default EVM eth_gasPrice = 0.05 gwei
      return jsonResponse({ jsonrpc: "2.0", id: 1, result: "0x2faf080" });
    };

    const summary = await runSnapshotIngestion({
      dbPath,
      env: {},
      fetchFn: mockFetch,
      sleepFn: async () => {},
      nowFn: () => new Date("2026-12-20T07:30:00.000Z"),
    });

    expect(summary.status).toBe("partial");
    expect(summary.chainsOk).toBe(9);
    expect(summary.chainsTotal).toBe(10);
    expect(summary.historyDays).toBe(2);

    const snapshot = readLatestSnapshot(dbPath);
    expect(snapshot).not.toBeNull();
    expect(snapshot!.chains).toHaveLength(10);
    const polygonCost = snapshot!.transferCosts.find(
      (c) => c.chainSlug === "polygon"
    )!;
    expect(polygonCost.status).toBe("error");
    const suiCost = snapshot!.transferCosts.find((c) => c.chainSlug === "sui")!;
    expect(suiCost.status).toBe("ok");
    const tronCost = snapshot!.transferCosts.find((c) => c.chainSlug === "tron")!;
    expect(tronCost.status).toBe("ok");
  });
});
