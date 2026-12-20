import { describe, expect, it } from "vitest";
import { TRACKED_CHAINS } from "@/lib/chains";
import {
  classifyHhi,
  computeChainSupplyAndMix,
  computeCostPer100UsdBps,
  computeEvmTransferFeeUsd,
  computeHhi,
  computeIssuerHistory,
  computeMedian,
  computeSolanaTransferFeeUsd,
  computeSuiTransferFeeUsd,
  computeTronTransferFeeUsd,
  generateTakeaways,
} from "@/lib/transforms";
import type { LlamaStablecoinAsset } from "@/lib/schemas";

describe("HHI and summary math", () => {
  it("computes standard Herfindahl-Hirschman Index on a 0-10000 scale", () => {
    expect(computeHhi([100])).toBe(10000);
    expect(computeHhi([50, 50])).toBe(5000);
    expect(computeHhi([60, 25, 10, 5])).toBe(4350);
    expect(computeHhi([20, 20, 20, 20, 20])).toBe(2000);
    expect(computeHhi([0, -5, Number.NaN])).toBe(0);
  });

  it("classifies HHI using DOJ/FTC concentration bands", () => {
    expect(classifyHhi(1200)).toBe("Unconcentrated");
    expect(classifyHhi(1500)).toBe("Moderately concentrated");
    expect(classifyHhi(2499.9)).toBe("Moderately concentrated");
    expect(classifyHhi(2500)).toBe("Highly concentrated");
  });

  it("computes medians cleanly across odd, even, empty, and non-finite inputs", () => {
    expect(computeMedian([])).toBeNull();
    expect(computeMedian([Number.NaN, Number.POSITIVE_INFINITY])).toBeNull();
    expect(computeMedian([5, 1, 9])).toBe(5);
    expect(computeMedian([10, 2, 4, 8])).toBe(6);
  });

  it("converts transfer fees to basis points of a $100 transfer", () => {
    expect(computeCostPer100UsdBps(0)).toBe(0);
    expect(computeCostPer100UsdBps(0.01)).toBeCloseTo(1, 6);
    expect(computeCostPer100UsdBps(1.0)).toBeCloseTo(100, 6);
    expect(computeCostPer100UsdBps(-2)).toBe(0);
  });
});

describe("multi-protocol transfer fee calculators", () => {
  it("computes EVM ERC-20 transfer fees from wei, gas units, and native price", () => {
    // 10 gwei * 65,000 gas = 0.00065 ETH; at $2,000/ETH = $1.30
    const fee = computeEvmTransferFeeUsd(10_000_000_000n, 65_000, 2000);
    expect(fee).toBeCloseTo(1.3, 6);
    expect(computeEvmTransferFeeUsd(0n, 65_000, 2000)).toBe(0);
    expect(computeEvmTransferFeeUsd(-1n, 65_000, 2000)).toBe(0);
  });

  it("computes Solana SPL transfer fees from base lamports and priority fee", () => {
    // 5,000 base + (10,000 microLamports/CU * 50,000 CU / 1e6 = 500 lamports) = 5,500 lamports = 5.5e-6 SOL
    const fee = computeSolanaTransferFeeUsd(5_000, 10_000, 50_000, 100);
    expect(fee).toBeCloseTo(0.00055, 8);
  });

  it("computes Tron TRC-20 unstaked burn transfer fee", () => {
    // (100 sun/energy * 65,000 + 1,000 sun/byte * 345) = 6,845,000 sun = 6.845 TRX; at $0.30 = $2.0535
    const fee = computeTronTransferFeeUsd(100, 65_000, 1000, 345, 0.3);
    expect(fee).toBeCloseTo(2.0535, 6);
  });

  it("computes Sui coin transfer fee from epoch reference gas price and net storage", () => {
    // (100 MIST * 2,000 + 1,500,000 MIST) = 1,700,000 MIST = 0.0017 SUI; at $1.00 = $0.0017
    const fee = computeSuiTransferFeeUsd(100, 2_000, 1_500_000, 1.0);
    expect(fee).toBeCloseTo(0.0017, 7);
  });
});

describe("computeChainSupplyAndMix", () => {
  it("filters to peggedUSD, groups Sky DAI+USDS, computes net flows and shares", () => {
    const assets: LlamaStablecoinAsset[] = [
      {
        id: "1",
        name: "Tether",
        symbol: "USDT",
        pegType: "peggedUSD",
        chainCirculating: {
          Ethereum: {
            current: { peggedUSD: 60_000_000_000 },
            circulatingPrevWeek: { peggedUSD: 59_000_000_000 },
            circulatingPrevMonth: { peggedUSD: 58_000_000_000 },
          },
          Tron: {
            current: { peggedUSD: 80_000_000_000 },
            circulatingPrevWeek: { peggedUSD: 79_000_000_000 },
            circulatingPrevMonth: { peggedUSD: 75_000_000_000 },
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
            current: { peggedUSD: 30_000_000_000 },
            circulatingPrevWeek: { peggedUSD: 31_000_000_000 },
            circulatingPrevMonth: { peggedUSD: 32_000_000_000 },
          },
          Base: {
            current: { peggedUSD: 5_000_000_000 },
            circulatingPrevWeek: { peggedUSD: 4_800_000_000 },
            circulatingPrevMonth: { peggedUSD: 4_000_000_000 },
          },
        },
      },
      {
        id: "5",
        name: "Dai",
        symbol: "DAI",
        pegType: "peggedUSD",
        chainCirculating: {
          Ethereum: {
            current: { peggedUSD: 3_000_000_000 },
            circulatingPrevMonth: { peggedUSD: 3_000_000_000 },
          },
        },
      },
      {
        id: "209",
        name: "Sky Dollar",
        symbol: "USDS",
        pegType: "peggedUSD",
        chainCirculating: {
          Ethereum: {
            current: { peggedUSD: 2_000_000_000 },
            circulatingPrevMonth: { peggedUSD: 1_500_000_000 },
          },
        },
      },
      {
        id: "999",
        name: "Euro Coin",
        symbol: "EURC",
        pegType: "peggedEUR",
        chainCirculating: {
          Ethereum: {
            current: { peggedUSD: 99_000_000_000 },
          },
        },
      },
    ];

    const result = computeChainSupplyAndMix(assets, TRACKED_CHAINS);

    // Total excludes EURC: 95B Eth + 80B Tron + 5B Base = 180B
    expect(result.totalSupplyUsd).toBe(180_000_000_000);
    // 30d net flow: Eth (+2B -2B +0 +0.5B = +0.5B) + Tron (+5B) + Base (+1B) = +6.5B
    expect(result.totalNetFlow30dUsd).toBe(6_500_000_000);

    expect(result.chains[0].chainSlug).toBe("ethereum");
    expect(result.chains[0].supplyUsd).toBe(95_000_000_000);
    expect(result.chains[0].netFlow30dUsd).toBe(500_000_000);
    expect(result.chains[0].dominantIssuer).toBe("USDT");

    const baseRow = result.chains.find((c) => c.chainSlug === "base")!;
    expect(baseRow.dominantIssuer).toBe("USDC");
    expect(baseRow.dominantIssuerSharePct).toBeCloseTo(100, 4);
    expect(baseRow.flow30dPct).toBeCloseTo(25, 4);

    // Sky bucket combines DAI (3B) + USDS (2B) = 5B on Ethereum
    const ethSky = result.issuerMix.find(
      (m) => m.chainSlug === "ethereum" && m.issuerSymbol === "DAI/USDS"
    )!;
    expect(ethSky.supplyUsd).toBe(5_000_000_000);

    // Untracked/zero chain has null flow30dPct, not NaN or Infinity
    const suiRow = result.chains.find((c) => c.chainSlug === "sui")!;
    expect(suiRow.supplyUsd).toBe(0);
    expect(suiRow.flow30dPct).toBeNull();
  });
});

describe("computeIssuerHistory", () => {
  it("aligns UTC dates, carries forward missing points, clamps Other >= 0, and computes daily HHI", () => {
    const day1 = Date.UTC(2026, 9, 1) / 1000;
    const day2 = Date.UTC(2026, 9, 2) / 1000;
    const day3 = Date.UTC(2026, 9, 3) / 1000;

    const history = computeIssuerHistory(
      [
        { date: day1, totalCirculatingUSD: { peggedUSD: 100 } },
        { date: day2, totalCirculatingUSD: { peggedUSD: 100 } },
        { date: day3, totalCirculatingUSD: { peggedUSD: 90 } }, // deliberately smaller than sum of issuers
      ],
      {
        usdt: [
          { date: day1, circulating: { peggedUSD: 60 } },
          { date: day3, circulating: { peggedUSD: 65 } }, // day2 missing -> should carry 60
        ],
        usdc: [
          { date: day1, circulating: { peggedUSD: 30 } },
          { date: day2, circulating: { peggedUSD: 30 } },
          { date: day3, circulating: { peggedUSD: 35 } },
        ],
        dai: [{ date: day1, circulating: { peggedUSD: 5 } }],
        usds: [{ date: day1, circulating: { peggedUSD: 2 } }],
        usde: [{ date: day1, circulating: { peggedUSD: 1 } }],
      },
      2
    );

    // Window restricted to last 2 days, while carrying forward day1 USDT value into day2
    expect(history).toHaveLength(2);
    expect(history[0].date).toBe("2026-10-02");
    expect(history[0].usdtUsd).toBe(60);
    expect(history[0].usdsUsd).toBe(7);
    expect(history[1].date).toBe("2026-10-03");
    expect(history[1].otherUsd).toBe(0);
    expect(history[1].totalSupplyUsd).toBe(108); // 65 USDT + 35 USDC + 7 DAI/USDS + 1 USDe > 90 raw total
    expect(history[1].hhi).toBeGreaterThan(4000);
  });

  it("carries forward within the requested window cleanly", () => {
    const day1 = Date.UTC(2026, 9, 1) / 1000;
    const day2 = Date.UTC(2026, 9, 2) / 1000;
    const history = computeIssuerHistory(
      [
        { date: day1, totalCirculatingUSD: { peggedUSD: 100 } },
        { date: day2, totalCirculatingUSD: { peggedUSD: 100 } },
      ],
      {
        usdt: [{ date: day1, circulating: { peggedUSD: 60 } }],
        usdc: [
          { date: day1, circulating: { peggedUSD: 30 } },
          { date: day2, circulating: { peggedUSD: 30 } },
        ],
        dai: [{ date: day1, circulating: { peggedUSD: 5 } }],
        usds: [{ date: day1, circulating: { peggedUSD: 5 } }],
        usde: [],
      },
      10
    );

    expect(history).toHaveLength(2);
    expect(history[1].usdtUsd).toBe(60);
    expect(history[1].usdsUsd).toBe(10);
    expect(history[1].otherUsd).toBe(0);
    expect(history[1].hhi).toBe(4600);
  });
});

describe("generateTakeaways", () => {
  it("produces 3 concrete takeaways for healthy snapshots and handles degraded RPCs", () => {
    const baseSnapshot = {
      run: {
        id: 1,
        startedAt: "2026-12-20T00:00:00.000Z",
        completedAt: "2026-12-20T00:00:05.000Z",
        status: "ok" as const,
        sourceSummary: {
          stablecoinAssetCount: 400,
          historyDays: 90,
          rpcOkCount: 2,
          rpcStaleCount: 0,
          rpcErrorCount: 0,
          durationMs: 1200,
          notes: [],
        },
        totalSupplyUsd: 200_000_000_000,
        totalNetFlow30dUsd: 4_000_000_000,
        hhi: 4400,
        chainsOk: 2,
        chainsTotal: 2,
      },
      chains: [
        {
          chainSlug: "ethereum",
          chainName: "Ethereum",
          category: "L1" as const,
          supplyUsd: 110_000_000_000,
          supplyPrev7dUsd: 109_000_000_000,
          supplyPrev30dUsd: 108_000_000_000,
          netFlow7dUsd: 1_000_000_000,
          netFlow30dUsd: 2_000_000_000,
          flow30dPct: 1.85,
          shareOfTotalPct: 55,
          dominantIssuer: "USDT" as const,
          dominantIssuerSharePct: 52,
        },
        {
          chainSlug: "tron",
          chainName: "Tron",
          category: "Alt-VM" as const,
          supplyUsd: 80_000_000_000,
          supplyPrev7dUsd: 78_000_000_000,
          supplyPrev30dUsd: 75_000_000_000,
          netFlow7dUsd: 2_000_000_000,
          netFlow30dUsd: 5_000_000_000,
          flow30dPct: 6.67,
          shareOfTotalPct: 40,
          dominantIssuer: "USDT" as const,
          dominantIssuerSharePct: 98,
        },
        {
          chainSlug: "base",
          chainName: "Base",
          category: "EVM L2" as const,
          supplyUsd: 10_000_000_000,
          supplyPrev7dUsd: 10_500_000_000,
          supplyPrev30dUsd: 13_000_000_000,
          netFlow7dUsd: -500_000_000,
          netFlow30dUsd: -3_000_000_000,
          flow30dPct: -23.08,
          shareOfTotalPct: 5,
          dominantIssuer: "USDC" as const,
          dominantIssuerSharePct: 91,
        },
      ],
      issuerMix: [],
      transferCosts: [
        {
          chainSlug: "tron",
          chainName: "Tron",
          nativeSymbol: "TRX",
          nativePriceUsd: 0.28,
          gasUnitLabel: "sun/energy",
          gasPriceRaw: 100,
          estimatedFeeUsd: 1.9,
          costPer100UsdBps: 190,
          rpcSource: "public" as const,
          latencyMs: 200,
          status: "ok" as const,
          errorMessage: null,
          observedAt: "2026-12-20T00:00:05.000Z",
        },
        {
          chainSlug: "base",
          chainName: "Base",
          nativeSymbol: "ETH",
          nativePriceUsd: 2000,
          gasUnitLabel: "gwei",
          gasPriceRaw: 0.01,
          estimatedFeeUsd: 0.0013,
          costPer100UsdBps: 0.13,
          rpcSource: "public" as const,
          latencyMs: 180,
          status: "ok" as const,
          errorMessage: null,
          observedAt: "2026-12-20T00:00:05.000Z",
        },
      ],
      issuerHistory: [],
    };

    const takeaways = generateTakeaways(baseSnapshot);
    expect(takeaways).toHaveLength(3);
    expect(takeaways[0].headline).toContain("Tron led 30d inflows");
    expect(takeaways[1].headline).toContain("98% USDT");
    expect(takeaways[1].headline).toContain("91% USDC");
    expect(takeaways[2].headline).toContain("spread");

    const degraded = generateTakeaways({
      ...baseSnapshot,
      transferCosts: [],
    });
    expect(degraded[2].headline).toContain("degraded");
  });
});
