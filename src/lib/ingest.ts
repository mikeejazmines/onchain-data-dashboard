import {
  TRACKED_CHAINS,
  TRACKED_ISSUER_LLAMA_IDS,
  type TrackedChainConfig,
} from "./chains";
import {
  openWritableDb,
  readPreviousTransferCosts,
  resolveDbPath,
  writeSnapshot,
} from "./db";
import { fetchJson } from "./http";
import {
  evmGasPriceResponseSchema,
  llamaAssetHistoryResponseSchema,
  llamaCoinsPriceResponseSchema,
  llamaStablecoinsResponseSchema,
  llamaTotalChartResponseSchema,
  solanaPriorityFeeResponseSchema,
  suiGraphqlGasPriceResponseSchema,
  tronChainParametersResponseSchema,
  type TransferCostRow,
} from "./schemas";
import {
  computeChainSupplyAndMix,
  computeCostPer100UsdBps,
  computeEvmTransferFeeUsd,
  computeIssuerHistory,
  computeMedian,
  computeSolanaTransferFeeUsd,
  computeSuiTransferFeeUsd,
  computeTronTransferFeeUsd,
} from "./transforms";

const STABLECOINS_API = "https://stablecoins.llama.fi";
const COINS_PRICE_API = "https://coins.llama.fi/prices/current";

export interface IngestOptions {
  dbPath?: string;
  env?: Record<string, string | undefined>;
  fetchFn?: typeof fetch;
  sleepFn?: (ms: number) => Promise<void>;
  nowFn?: () => Date;
  historyDays?: number;
}

function sanitizeErrorMessage(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  return raw.replace(/https?:\/\/\S+/gi, "[redacted-url]").slice(0, 180);
}

export async function probeRailTransferCost(
  chain: TrackedChainConfig,
  nativePriceUsd: number | null,
  previous: TransferCostRow | undefined,
  options: {
    env?: Record<string, string | undefined>;
    fetchFn?: typeof fetch;
    sleepFn?: (ms: number) => Promise<void>;
    nowIso: string;
  }
): Promise<TransferCostRow> {
  const env = options.env ?? process.env;
  const customUrl = env[chain.envVar]?.trim();
  const candidates: Array<{ url: string; source: "custom" | "public" }> = [];
  if (customUrl) {
    candidates.push({ url: customUrl, source: "custom" });
  }
  for (const url of chain.publicRpcUrls) {
    candidates.push({ url, source: "public" });
  }

  if (nativePriceUsd === null || !Number.isFinite(nativePriceUsd) || nativePriceUsd <= 0) {
    return fallbackOrError(chain, previous, options.nowIso, "Native token USD price unavailable");
  }

  let lastErr = "All RPC endpoints failed";

  for (const candidate of candidates) {
    const t0 = Date.now();
    try {
      if (chain.protocol === "evm") {
        const raw = await fetchJson<unknown>(candidate.url, {
          method: "POST",
          body: { jsonrpc: "2.0", id: 1, method: "eth_gasPrice", params: [] },
          timeoutMs: 7_000,
          retries: 1,
          fetchFn: options.fetchFn,
          sleepFn: options.sleepFn,
        });
        const parsed = evmGasPriceResponseSchema.parse(raw);
        const gasPriceWei = BigInt(parsed.result);
        const gasPriceGwei = Number(gasPriceWei) / 1e9;
        const feeUsd = computeEvmTransferFeeUsd(
          gasPriceWei,
          chain.evmGasUnits ?? 65_000,
          nativePriceUsd
        );
        return {
          chainSlug: chain.slug,
          chainName: chain.name,
          nativeSymbol: chain.nativeSymbol,
          nativePriceUsd,
          gasUnitLabel: chain.gasUnitLabel,
          gasPriceRaw: gasPriceGwei,
          estimatedFeeUsd: feeUsd,
          costPer100UsdBps: computeCostPer100UsdBps(feeUsd),
          rpcSource: candidate.source,
          latencyMs: Date.now() - t0,
          status: "ok",
          errorMessage: null,
          observedAt: options.nowIso,
        };
      }

      if (chain.protocol === "solana") {
        const raw = await fetchJson<unknown>(candidate.url, {
          method: "POST",
          body: {
            jsonrpc: "2.0",
            id: 1,
            method: "getRecentPrioritizationFees",
            params: [],
          },
          timeoutMs: 7_000,
          retries: 1,
          fetchFn: options.fetchFn,
          sleepFn: options.sleepFn,
        });
        const parsed = solanaPriorityFeeResponseSchema.parse(raw);
        const medianPriority =
          computeMedian(parsed.result.map((r) => r.prioritizationFee)) ?? 0;
        const feeUsd = computeSolanaTransferFeeUsd(
          5_000,
          medianPriority,
          50_000,
          nativePriceUsd
        );
        return {
          chainSlug: chain.slug,
          chainName: chain.name,
          nativeSymbol: chain.nativeSymbol,
          nativePriceUsd,
          gasUnitLabel: chain.gasUnitLabel,
          gasPriceRaw: medianPriority,
          estimatedFeeUsd: feeUsd,
          costPer100UsdBps: computeCostPer100UsdBps(feeUsd),
          rpcSource: candidate.source,
          latencyMs: Date.now() - t0,
          status: "ok",
          errorMessage: null,
          observedAt: options.nowIso,
        };
      }

      if (chain.protocol === "tron") {
        const endpoint = candidate.url.endsWith("/wallet/getchainparameters")
          ? candidate.url
          : `${candidate.url.replace(/\/+$/, "")}/wallet/getchainparameters`;
        const raw = await fetchJson<unknown>(endpoint, {
          method: "POST",
          body: {},
          timeoutMs: 7_000,
          retries: 1,
          fetchFn: options.fetchFn,
          sleepFn: options.sleepFn,
        });
        const parsed = tronChainParametersResponseSchema.parse(raw);
        const energyParam = parsed.chainParameter.find(
          (p) => p.key === "getEnergyFee"
        )?.value;
        const txFeeParam = parsed.chainParameter.find(
          (p) => p.key === "getTransactionFee"
        )?.value;

        if (typeof energyParam !== "number" || typeof txFeeParam !== "number") {
          throw new Error("Missing Tron energy/bandwidth chain parameters");
        }

        const feeUsd = computeTronTransferFeeUsd(
          energyParam,
          65_000,
          txFeeParam,
          345,
          nativePriceUsd
        );
        return {
          chainSlug: chain.slug,
          chainName: chain.name,
          nativeSymbol: chain.nativeSymbol,
          nativePriceUsd,
          gasUnitLabel: chain.gasUnitLabel,
          gasPriceRaw: energyParam,
          estimatedFeeUsd: feeUsd,
          costPer100UsdBps: computeCostPer100UsdBps(feeUsd),
          rpcSource: candidate.source,
          latencyMs: Date.now() - t0,
          status: "ok",
          errorMessage: null,
          observedAt: options.nowIso,
        };
      }

      if (chain.protocol === "sui") {
        const raw = await fetchJson<unknown>(candidate.url, {
          method: "POST",
          body: { query: "{ epoch { referenceGasPrice } }" },
          timeoutMs: 7_000,
          retries: 1,
          fetchFn: options.fetchFn,
          sleepFn: options.sleepFn,
        });
        const parsed = suiGraphqlGasPriceResponseSchema.parse(raw);
        const refPrice = parsed.data.epoch.referenceGasPrice;
        const feeUsd = computeSuiTransferFeeUsd(
          refPrice,
          2_000,
          1_500_000,
          nativePriceUsd
        );
        return {
          chainSlug: chain.slug,
          chainName: chain.name,
          nativeSymbol: chain.nativeSymbol,
          nativePriceUsd,
          gasUnitLabel: chain.gasUnitLabel,
          gasPriceRaw: refPrice,
          estimatedFeeUsd: feeUsd,
          costPer100UsdBps: computeCostPer100UsdBps(feeUsd),
          rpcSource: candidate.source,
          latencyMs: Date.now() - t0,
          status: "ok",
          errorMessage: null,
          observedAt: options.nowIso,
        };
      }
    } catch (err) {
      lastErr = sanitizeErrorMessage(err);
    }
  }

  return fallbackOrError(chain, previous, options.nowIso, lastErr);
}

function fallbackOrError(
  chain: TrackedChainConfig,
  previous: TransferCostRow | undefined,
  nowIso: string,
  errorMessage: string
): TransferCostRow {
  if (previous && previous.estimatedFeeUsd !== null) {
    return {
      ...previous,
      status: "stale",
      latencyMs: null,
      errorMessage: `Live probe failed (${errorMessage}); serving prior snapshot`,
    };
  }
  return {
    chainSlug: chain.slug,
    chainName: chain.name,
    nativeSymbol: chain.nativeSymbol,
    nativePriceUsd: null,
    gasUnitLabel: chain.gasUnitLabel,
    gasPriceRaw: null,
    estimatedFeeUsd: null,
    costPer100UsdBps: null,
    rpcSource: "public",
    latencyMs: null,
    status: "error",
    errorMessage,
    observedAt: nowIso,
  };
}

export interface IngestSummary {
  runId: number;
  status: "ok" | "partial";
  totalSupplyUsd: number;
  totalNetFlow30dUsd: number;
  hhi: number;
  chainsOk: number;
  chainsTotal: number;
  historyDays: number;
  durationMs: number;
}

export async function runSnapshotIngestion(
  options: IngestOptions = {}
): Promise<IngestSummary> {
  const nowFn = options.nowFn ?? (() => new Date());
  const startedAt = nowFn().toISOString();
  const t0 = Date.now();
  const historyDays = options.historyDays ?? 90;
  const dbPath = resolveDbPath(options.dbPath);

  const uniqueCoinIds = [
    ...new Set(TRACKED_CHAINS.map((c) => c.coinGeckoId)),
  ].join(",");

  const [stablecoinsRaw, totalChartRaw, pricesRaw, usdtRaw, usdcRaw, daiRaw, usdsRaw, usdeRaw] =
    await Promise.all([
      fetchJson<unknown>(`${STABLECOINS_API}/stablecoins?includePrices=true`, {
        timeoutMs: 20_000,
        fetchFn: options.fetchFn,
        sleepFn: options.sleepFn,
      }),
      fetchJson<unknown>(`${STABLECOINS_API}/stablecoincharts/all`, {
        timeoutMs: 20_000,
        fetchFn: options.fetchFn,
        sleepFn: options.sleepFn,
      }),
      fetchJson<unknown>(`${COINS_PRICE_API}/${uniqueCoinIds}`, {
        timeoutMs: 12_000,
        fetchFn: options.fetchFn,
        sleepFn: options.sleepFn,
      }),
      fetchJson<unknown>(
        `${STABLECOINS_API}/stablecoin/${TRACKED_ISSUER_LLAMA_IDS.usdt}`,
        { timeoutMs: 20_000, fetchFn: options.fetchFn, sleepFn: options.sleepFn }
      ),
      fetchJson<unknown>(
        `${STABLECOINS_API}/stablecoin/${TRACKED_ISSUER_LLAMA_IDS.usdc}`,
        { timeoutMs: 20_000, fetchFn: options.fetchFn, sleepFn: options.sleepFn }
      ),
      fetchJson<unknown>(
        `${STABLECOINS_API}/stablecoin/${TRACKED_ISSUER_LLAMA_IDS.dai}`,
        { timeoutMs: 20_000, fetchFn: options.fetchFn, sleepFn: options.sleepFn }
      ),
      fetchJson<unknown>(
        `${STABLECOINS_API}/stablecoin/${TRACKED_ISSUER_LLAMA_IDS.usds}`,
        { timeoutMs: 20_000, fetchFn: options.fetchFn, sleepFn: options.sleepFn }
      ),
      fetchJson<unknown>(
        `${STABLECOINS_API}/stablecoin/${TRACKED_ISSUER_LLAMA_IDS.usde}`,
        { timeoutMs: 20_000, fetchFn: options.fetchFn, sleepFn: options.sleepFn }
      ),
    ]);

  const stablecoins = llamaStablecoinsResponseSchema.parse(stablecoinsRaw);
  const totalChart = llamaTotalChartResponseSchema.parse(totalChartRaw);
  const prices = llamaCoinsPriceResponseSchema.parse(pricesRaw);
  const usdtHistory = llamaAssetHistoryResponseSchema.parse(usdtRaw);
  const usdcHistory = llamaAssetHistoryResponseSchema.parse(usdcRaw);
  const daiHistory = llamaAssetHistoryResponseSchema.parse(daiRaw);
  const usdsHistory = llamaAssetHistoryResponseSchema.parse(usdsRaw);
  const usdeHistory = llamaAssetHistoryResponseSchema.parse(usdeRaw);

  const aggregation = computeChainSupplyAndMix(
    stablecoins.peggedAssets,
    TRACKED_CHAINS
  );

  const issuerHistory = computeIssuerHistory(
    totalChart,
    {
      usdt: usdtHistory.tokens,
      usdc: usdcHistory.tokens,
      dai: daiHistory.tokens,
      usds: usdsHistory.tokens,
      usde: usdeHistory.tokens,
    },
    historyDays
  );

  const db = openWritableDb(dbPath);
  try {
    const previousCosts = readPreviousTransferCosts(db);
    const probeIso = nowFn().toISOString();

    const transferCosts = await Promise.all(
      TRACKED_CHAINS.map((chain) => {
        const nativePrice = prices.coins[chain.coinGeckoId]?.price ?? null;
        return probeRailTransferCost(
          chain,
          nativePrice,
          previousCosts.get(chain.slug),
          {
            env: options.env,
            fetchFn: options.fetchFn,
            sleepFn: options.sleepFn,
            nowIso: probeIso,
          }
        );
      })
    );

    const rpcOkCount = transferCosts.filter((c) => c.status === "ok").length;
    const rpcStaleCount = transferCosts.filter((c) => c.status === "stale").length;
    const rpcErrorCount = transferCosts.filter((c) => c.status === "error").length;
    const status: "ok" | "partial" =
      rpcOkCount === TRACKED_CHAINS.length ? "ok" : "partial";

    const completedAt = nowFn().toISOString();
    const durationMs = Date.now() - t0;

    const latestHhi =
      issuerHistory.length > 0
        ? issuerHistory[issuerHistory.length - 1].hhi
        : aggregation.currentHhi;

    const notes: string[] = [];
    if (rpcStaleCount > 0) {
      notes.push(`${rpcStaleCount} rail(s) fell back to prior snapshot transfer fees`);
    }
    if (rpcErrorCount > 0) {
      notes.push(`${rpcErrorCount} rail(s) had no live or prior transfer fee`);
    }

    const runId = writeSnapshot(db, {
      startedAt,
      completedAt,
      status,
      sourceSummary: {
        stablecoinAssetCount: stablecoins.peggedAssets.length,
        historyDays: issuerHistory.length,
        rpcOkCount,
        rpcStaleCount,
        rpcErrorCount,
        durationMs,
        notes,
      },
      totalSupplyUsd: aggregation.totalSupplyUsd,
      totalNetFlow30dUsd: aggregation.totalNetFlow30dUsd,
      hhi: latestHhi,
      chainsOk: rpcOkCount,
      chainsTotal: TRACKED_CHAINS.length,
      chains: aggregation.chains,
      issuerMix: aggregation.issuerMix,
      transferCosts,
      issuerHistory,
    });

    return {
      runId,
      status,
      totalSupplyUsd: aggregation.totalSupplyUsd,
      totalNetFlow30dUsd: aggregation.totalNetFlow30dUsd,
      hhi: latestHhi,
      chainsOk: rpcOkCount,
      chainsTotal: TRACKED_CHAINS.length,
      historyDays: issuerHistory.length,
      durationMs,
    };
  } finally {
    db.close();
  }
}
