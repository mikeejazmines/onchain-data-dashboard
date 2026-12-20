import {
  ISSUER_BUCKETS,
  ISSUER_DISPLAY_NAMES,
  TRACKED_CHAINS,
  classifyIssuerBucket,
  type IssuerBucket,
  type TrackedChainConfig,
} from "./chains";
import { formatFeeUsd, formatPct, formatSignedUsdCompact, formatUsdCompact } from "./format";
import type {
  AutoTakeaway,
  ChainSupplyRow,
  DashboardSnapshot,
  IssuerHistoryPoint,
  IssuerMixRow,
  LlamaAssetHistoryPoint,
  LlamaStablecoinAsset,
  LlamaTotalChartPoint,
} from "./schemas";

export function computeHhi(sharesPct: number[]): number {
  let sum = 0;
  for (const share of sharesPct) {
    if (!Number.isFinite(share) || share <= 0) continue;
    sum += share * share;
  }
  return Math.round(sum * 10) / 10;
}

export function classifyHhi(hhi: number): string {
  if (hhi >= 2500) return "Highly concentrated";
  if (hhi >= 1500) return "Moderately concentrated";
  return "Unconcentrated";
}

export function computeMedian(values: number[]): number | null {
  const clean = values
    .filter((v) => Number.isFinite(v))
    .sort((a, b) => a - b);
  if (clean.length === 0) return null;
  const mid = Math.floor(clean.length / 2);
  if (clean.length % 2 === 1) {
    return clean[mid];
  }
  return (clean[mid - 1] + clean[mid]) / 2;
}

export function computeCostPer100UsdBps(feeUsd: number): number {
  if (!Number.isFinite(feeUsd) || feeUsd < 0) return 0;
  return (feeUsd / 100) * 10_000;
}

export function computeEvmTransferFeeUsd(
  gasPriceWei: bigint,
  gasUnits: number,
  nativePriceUsd: number
): number {
  if (gasPriceWei < 0n || gasUnits <= 0 || nativePriceUsd <= 0) {
    return 0;
  }
  const feeEth = (Number(gasPriceWei) * gasUnits) / 1e18;
  return feeEth * nativePriceUsd;
}

export function computeSolanaTransferFeeUsd(
  baseLamports: number,
  medianPriorityMicroLamportsPerCu: number,
  computeUnits: number,
  solPriceUsd: number
): number {
  if (baseLamports < 0 || computeUnits < 0 || solPriceUsd <= 0) return 0;
  const priorityLamports =
    (Math.max(0, medianPriorityMicroLamportsPerCu) * computeUnits) / 1e6;
  const totalSol = (baseLamports + priorityLamports) / 1e9;
  return totalSol * solPriceUsd;
}

export function computeTronTransferFeeUsd(
  energyFeeSun: number,
  energyUnits: number,
  txFeeSunPerByte: number,
  bandwidthBytes: number,
  trxPriceUsd: number
): number {
  if (trxPriceUsd <= 0) return 0;
  const totalSun =
    Math.max(0, energyFeeSun) * Math.max(0, energyUnits) +
    Math.max(0, txFeeSunPerByte) * Math.max(0, bandwidthBytes);
  return (totalSun / 1e6) * trxPriceUsd;
}

export function computeSuiTransferFeeUsd(
  referenceGasPriceMist: number,
  computationUnits: number,
  netStorageMist: number,
  suiPriceUsd: number
): number {
  if (suiPriceUsd <= 0) return 0;
  const totalMist =
    Math.max(0, referenceGasPriceMist) * Math.max(0, computationUnits) +
    Math.max(0, netStorageMist);
  return (totalMist / 1e9) * suiPriceUsd;
}

export interface ChainAggregationResult {
  chains: ChainSupplyRow[];
  issuerMix: IssuerMixRow[];
  totalSupplyUsd: number;
  totalNetFlow30dUsd: number;
  globalIssuerSharesPct: Record<IssuerBucket, number>;
  currentHhi: number;
}

export function computeChainSupplyAndMix(
  assets: LlamaStablecoinAsset[],
  trackedChains: readonly TrackedChainConfig[] = TRACKED_CHAINS
): ChainAggregationResult {
  const byLlamaName = new Map<string, TrackedChainConfig>();
  for (const chain of trackedChains) {
    byLlamaName.set(chain.llamaName, chain);
  }

  const acc = new Map<
    string,
    {
      config: TrackedChainConfig;
      supplyUsd: number;
      prev7dUsd: number;
      prev30dUsd: number;
      issuers: Record<IssuerBucket, number>;
    }
  >();

  for (const chain of trackedChains) {
    acc.set(chain.slug, {
      config: chain,
      supplyUsd: 0,
      prev7dUsd: 0,
      prev30dUsd: 0,
      issuers: {
        USDT: 0,
        USDC: 0,
        "DAI/USDS": 0,
        USDe: 0,
        Other: 0,
      },
    });
  }

  const globalIssuers: Record<IssuerBucket, number> = {
    USDT: 0,
    USDC: 0,
    "DAI/USDS": 0,
    USDe: 0,
    Other: 0,
  };

  for (const asset of assets) {
    if (asset.pegType !== "peggedUSD") continue;
    const bucket = classifyIssuerBucket(asset.symbol, asset.id);
    const chainMap = asset.chainCirculating ?? {};

    for (const [llamaChainName, values] of Object.entries(chainMap)) {
      const cfg = byLlamaName.get(llamaChainName);
      if (!cfg) continue;

      const cur = Math.max(0, values.current?.peggedUSD ?? 0);
      const prev7d = Math.max(0, values.circulatingPrevWeek?.peggedUSD ?? cur);
      const prev30d = Math.max(0, values.circulatingPrevMonth?.peggedUSD ?? cur);

      const entry = acc.get(cfg.slug)!;
      entry.supplyUsd += cur;
      entry.prev7dUsd += prev7d;
      entry.prev30dUsd += prev30d;
      entry.issuers[bucket] += cur;
      globalIssuers[bucket] += cur;
    }
  }

  let totalSupplyUsd = 0;
  let totalNetFlow30dUsd = 0;
  for (const entry of acc.values()) {
    totalSupplyUsd += entry.supplyUsd;
    totalNetFlow30dUsd += entry.supplyUsd - entry.prev30dUsd;
  }

  const chains: ChainSupplyRow[] = [];
  const issuerMix: IssuerMixRow[] = [];

  for (const entry of acc.values()) {
    const netFlow7dUsd = entry.supplyUsd - entry.prev7dUsd;
    const netFlow30dUsd = entry.supplyUsd - entry.prev30dUsd;
    const flow30dPct =
      entry.prev30dUsd > 0 ? (netFlow30dUsd / entry.prev30dUsd) * 100 : null;
    const shareOfTotalPct =
      totalSupplyUsd > 0 ? (entry.supplyUsd / totalSupplyUsd) * 100 : 0;

    let dominantIssuer: IssuerBucket = "Other";
    let dominantValue = -1;
    for (const bucket of ISSUER_BUCKETS) {
      const val = entry.issuers[bucket];
      if (val > dominantValue) {
        dominantValue = val;
        dominantIssuer = bucket;
      }
      issuerMix.push({
        chainSlug: entry.config.slug,
        issuerSymbol: bucket,
        issuerName: ISSUER_DISPLAY_NAMES[bucket],
        supplyUsd: val,
        chainSharePct: entry.supplyUsd > 0 ? (val / entry.supplyUsd) * 100 : 0,
      });
    }

    const dominantIssuerSharePct =
      entry.supplyUsd > 0 ? (Math.max(0, dominantValue) / entry.supplyUsd) * 100 : 0;

    chains.push({
      chainSlug: entry.config.slug,
      chainName: entry.config.name,
      category: entry.config.category,
      supplyUsd: entry.supplyUsd,
      supplyPrev7dUsd: entry.prev7dUsd,
      supplyPrev30dUsd: entry.prev30dUsd,
      netFlow7dUsd,
      netFlow30dUsd,
      flow30dPct,
      shareOfTotalPct,
      dominantIssuer,
      dominantIssuerSharePct,
    });
  }

  chains.sort((a, b) => b.supplyUsd - a.supplyUsd);

  const globalIssuerSharesPct: Record<IssuerBucket, number> = {
    USDT: 0,
    USDC: 0,
    "DAI/USDS": 0,
    USDe: 0,
    Other: 0,
  };
  for (const bucket of ISSUER_BUCKETS) {
    globalIssuerSharesPct[bucket] =
      totalSupplyUsd > 0 ? (globalIssuers[bucket] / totalSupplyUsd) * 100 : 0;
  }

  const currentHhi = computeHhi(Object.values(globalIssuerSharesPct));

  return {
    chains,
    issuerMix,
    totalSupplyUsd,
    totalNetFlow30dUsd,
    globalIssuerSharesPct,
    currentHhi,
  };
}

function toUtcDateKey(unixSeconds: number): string {
  return new Date(unixSeconds * 1000).toISOString().slice(0, 10);
}

function indexHistoryByDate(
  points: LlamaAssetHistoryPoint[]
): Map<string, number> {
  const map = new Map<string, number>();
  for (const point of points) {
    const val = point.circulating?.peggedUSD;
    if (typeof val !== "number" || !Number.isFinite(val)) continue;
    map.set(toUtcDateKey(point.date), Math.max(0, val));
  }
  return map;
}

export function computeIssuerHistory(
  totalChart: LlamaTotalChartPoint[],
  issuerSeries: {
    usdt: LlamaAssetHistoryPoint[];
    usdc: LlamaAssetHistoryPoint[];
    dai: LlamaAssetHistoryPoint[];
    usds: LlamaAssetHistoryPoint[];
    usde: LlamaAssetHistoryPoint[];
  },
  days = 90
): IssuerHistoryPoint[] {
  const totalByDate = new Map<string, number>();
  for (const pt of totalChart) {
    const val =
      pt.totalCirculatingUSD?.peggedUSD ?? pt.totalCirculating?.peggedUSD;
    if (typeof val !== "number" || !Number.isFinite(val) || val <= 0) continue;
    totalByDate.set(toUtcDateKey(pt.date), val);
  }

  const usdtMap = indexHistoryByDate(issuerSeries.usdt);
  const usdcMap = indexHistoryByDate(issuerSeries.usdc);
  const daiMap = indexHistoryByDate(issuerSeries.dai);
  const usdsMap = indexHistoryByDate(issuerSeries.usds);
  const usdeMap = indexHistoryByDate(issuerSeries.usde);

  const sortedDates = [...totalByDate.keys()].sort();
  const startIndex = Math.max(0, sortedDates.length - days);

  let lastUsdt = 0;
  let lastUsdc = 0;
  let lastDai = 0;
  let lastUsds = 0;
  let lastUsde = 0;

  const result: IssuerHistoryPoint[] = [];

  for (let i = 0; i < sortedDates.length; i++) {
    const date = sortedDates[i];
    const usdtUsd = usdtMap.has(date) ? usdtMap.get(date)! : lastUsdt;
    const usdcUsd = usdcMap.has(date) ? usdcMap.get(date)! : lastUsdc;
    const daiUsd = daiMap.has(date) ? daiMap.get(date)! : lastDai;
    const usdsOnlyUsd = usdsMap.has(date) ? usdsMap.get(date)! : lastUsds;
    const usdeUsd = usdeMap.has(date) ? usdeMap.get(date)! : lastUsde;

    lastUsdt = usdtUsd;
    lastUsdc = usdcUsd;
    lastDai = daiUsd;
    lastUsds = usdsOnlyUsd;
    lastUsde = usdeUsd;

    if (i < startIndex) continue;

    const rawTotal = totalByDate.get(date) ?? 0;
    const usdsUsd = daiUsd + usdsOnlyUsd;
    const trackedMajorSum = usdtUsd + usdcUsd + usdsUsd + usdeUsd;
    const totalSupplyUsd = Math.max(rawTotal, trackedMajorSum);
    const otherUsd = Math.max(0, totalSupplyUsd - trackedMajorSum);

    const shares =
      totalSupplyUsd > 0
        ? [
            (usdtUsd / totalSupplyUsd) * 100,
            (usdcUsd / totalSupplyUsd) * 100,
            (usdsUsd / totalSupplyUsd) * 100,
            (usdeUsd / totalSupplyUsd) * 100,
            (otherUsd / totalSupplyUsd) * 100,
          ]
        : [];

    result.push({
      date,
      totalSupplyUsd,
      usdtUsd,
      usdcUsd,
      usdsUsd,
      usdeUsd,
      otherUsd,
      hhi: computeHhi(shares),
    });
  }

  return result;
}

export function generateTakeaways(
  snapshot: Omit<DashboardSnapshot, "takeaways">
): AutoTakeaway[] {
  const takeaways: AutoTakeaway[] = [];

  const chains = snapshot.chains;
  if (chains.length > 0) {
    const topStock = [...chains].sort((a, b) => b.supplyUsd - a.supplyUsd)[0];
    const topFlow = [...chains].sort((a, b) => b.netFlow30dUsd - a.netFlow30dUsd)[0];
    const worstFlow = [...chains].sort((a, b) => a.netFlow30dUsd - b.netFlow30dUsd)[0];

    const sameLeader = topStock.chainSlug === topFlow.chainSlug;
    takeaways.push({
      id: "stock-vs-flow",
      label: "Stock vs. 30-day flow",
      headline: sameLeader
        ? `${topFlow.chainName} leads both stock (${formatUsdCompact(topStock.supplyUsd)}) and 30d inflows (${formatSignedUsdCompact(topFlow.netFlow30dUsd)})`
        : `${topFlow.chainName} led 30d inflows (${formatSignedUsdCompact(topFlow.netFlow30dUsd)}) while ${topStock.chainName} holds ${formatPct(topStock.shareOfTotalPct, 1)} of stock`,
      detail:
        worstFlow.netFlow30dUsd < 0
          ? `${worstFlow.chainName} saw the largest 30-day contraction at ${formatSignedUsdCompact(worstFlow.netFlow30dUsd)}.`
          : `All ${chains.length} tracked rails posted flat or positive 30-day net supply changes.`,
    });

    const usdtSpecialized = [...chains]
      .filter((c) => c.dominantIssuer === "USDT" && c.supplyUsd > 500_000_000)
      .sort((a, b) => b.dominantIssuerSharePct - a.dominantIssuerSharePct)[0];
    const usdcSpecialized = [...chains]
      .filter((c) => c.dominantIssuer === "USDC" && c.supplyUsd > 500_000_000)
      .sort((a, b) => b.dominantIssuerSharePct - a.dominantIssuerSharePct)[0];

    if (usdtSpecialized && usdcSpecialized) {
      takeaways.push({
        id: "issuer-specialization",
        label: "Rail specialization",
        headline: `${usdtSpecialized.chainName} is ${formatPct(usdtSpecialized.dominantIssuerSharePct, 0)} USDT while ${usdcSpecialized.chainName} is ${formatPct(usdcSpecialized.dominantIssuerSharePct, 0)} USDC`,
        detail: `Issuer distribution splits sharply by settlement rail rather than mirroring global market share.`,
      });
    } else {
      takeaways.push({
        id: "issuer-specialization",
        label: "Rail specialization",
        headline: `${topStock.chainName} relies on ${topStock.dominantIssuer} for ${formatPct(topStock.dominantIssuerSharePct, 1)} of its supply`,
        detail: `Tracked stablecoin concentration sits at an HHI of ${Math.round(snapshot.run.hhi).toLocaleString("en-US")} (${classifyHhi(snapshot.run.hhi).toLowerCase()}).`,
      });
    }
  }

  const validCosts = snapshot.transferCosts
    .filter((c) => c.estimatedFeeUsd !== null && c.estimatedFeeUsd > 0)
    .sort((a, b) => (a.estimatedFeeUsd ?? 0) - (b.estimatedFeeUsd ?? 0));

  if (validCosts.length >= 2) {
    const cheapest = validCosts[0];
    const priciest = validCosts[validCosts.length - 1];
    const medianFee = computeMedian(
      validCosts.map((c) => c.estimatedFeeUsd as number)
    );
    const ratio =
      cheapest.estimatedFeeUsd && priciest.estimatedFeeUsd
        ? priciest.estimatedFeeUsd / cheapest.estimatedFeeUsd
        : null;

    const ratioText =
      ratio && ratio >= 10
        ? `${Math.round(ratio).toLocaleString("en-US")}x spread`
        : ratio
          ? `${ratio.toFixed(1)}x spread`
          : "wide fee spread";

    takeaways.push({
      id: "transfer-economics",
      label: "Transfer economics",
      headline: `${priciest.chainName} (${formatFeeUsd(priciest.estimatedFeeUsd!)}) vs. ${cheapest.chainName} (${formatFeeUsd(cheapest.estimatedFeeUsd!)}) creates a ${ratioText}`,
      detail: `Median observed transfer cost across ${validCosts.length} live rails is ${medianFee !== null ? formatFeeUsd(medianFee) : "n/a"} per standard USD transfer.`,
    });
  } else {
    takeaways.push({
      id: "transfer-economics",
      label: "Transfer economics",
      headline: `Transfer cost telemetry is degraded across public RPC endpoints`,
      detail: `Check the Methodology & Pipeline Health panel for per-rail RPC error details.`,
    });
  }

  return takeaways;
}
