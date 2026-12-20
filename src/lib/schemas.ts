import { z } from "zod";
import type { ChainCategory, IssuerBucket } from "./chains";

const peggedValueSchema = z
  .object({
    peggedUSD: z.number().finite().optional(),
  })
  .passthrough();

export const llamaChainCirculatingSchema = z
  .object({
    current: peggedValueSchema.optional(),
    circulatingPrevDay: peggedValueSchema.optional(),
    circulatingPrevWeek: peggedValueSchema.optional(),
    circulatingPrevMonth: peggedValueSchema.optional(),
  })
  .passthrough();

export const llamaStablecoinAssetSchema = z
  .object({
    id: z.union([z.string(), z.number()]).transform(String),
    name: z.string(),
    symbol: z.string(),
    pegType: z.string().optional(),
    chainCirculating: z.record(z.string(), llamaChainCirculatingSchema).optional(),
  })
  .passthrough();

export const llamaStablecoinsResponseSchema = z.object({
  peggedAssets: z.array(llamaStablecoinAssetSchema),
});

export const llamaTotalChartPointSchema = z
  .object({
    date: z.union([z.string(), z.number()]).transform((v) => Number(v)),
    totalCirculatingUSD: peggedValueSchema.optional(),
    totalCirculating: peggedValueSchema.optional(),
  })
  .passthrough();

export const llamaTotalChartResponseSchema = z.array(llamaTotalChartPointSchema);

export const llamaAssetHistoryPointSchema = z
  .object({
    date: z.union([z.string(), z.number()]).transform((v) => Number(v)),
    circulating: peggedValueSchema.optional(),
  })
  .passthrough();

export const llamaAssetHistoryResponseSchema = z
  .object({
    id: z.union([z.string(), z.number()]).transform(String),
    symbol: z.string(),
    tokens: z.array(llamaAssetHistoryPointSchema),
  })
  .passthrough();

export const llamaCoinsPriceResponseSchema = z.object({
  coins: z.record(
    z.string(),
    z
      .object({
        price: z.number().finite().positive(),
        symbol: z.string().optional(),
        timestamp: z.number().optional(),
      })
      .passthrough()
  ),
});

export const evmGasPriceResponseSchema = z.object({
  result: z
    .string()
    .regex(/^0x[0-9a-fA-F]+$/, "Expected hex gas price from eth_gasPrice"),
});

export const solanaPriorityFeeResponseSchema = z.object({
  result: z.array(
    z.object({
      slot: z.number(),
      prioritizationFee: z.number().nonnegative(),
    })
  ),
});

export const tronChainParametersResponseSchema = z.object({
  chainParameter: z.array(
    z.object({
      key: z.string(),
      value: z.number().optional(),
    })
  ),
});

export const suiGraphqlGasPriceResponseSchema = z.object({
  data: z.object({
    epoch: z.object({
      referenceGasPrice: z.union([z.string(), z.number()]).transform(Number),
    }),
  }),
});

export type LlamaStablecoinAsset = z.infer<typeof llamaStablecoinAssetSchema>;
export type LlamaTotalChartPoint = z.infer<typeof llamaTotalChartPointSchema>;
export type LlamaAssetHistoryPoint = z.infer<typeof llamaAssetHistoryPointSchema>;

export interface ChainSupplyRow {
  chainSlug: string;
  chainName: string;
  category: ChainCategory;
  supplyUsd: number;
  supplyPrev7dUsd: number;
  supplyPrev30dUsd: number;
  netFlow7dUsd: number;
  netFlow30dUsd: number;
  flow30dPct: number | null;
  shareOfTotalPct: number;
  dominantIssuer: IssuerBucket;
  dominantIssuerSharePct: number;
}

export interface IssuerMixRow {
  chainSlug: string;
  issuerSymbol: IssuerBucket;
  issuerName: string;
  supplyUsd: number;
  chainSharePct: number;
}

export type TransferCostStatus = "ok" | "stale" | "error";

export interface TransferCostRow {
  chainSlug: string;
  chainName: string;
  nativeSymbol: string;
  nativePriceUsd: number | null;
  gasUnitLabel: string;
  gasPriceRaw: number | null;
  estimatedFeeUsd: number | null;
  costPer100UsdBps: number | null;
  rpcSource: "custom" | "public";
  latencyMs: number | null;
  status: TransferCostStatus;
  errorMessage: string | null;
  observedAt: string;
}

export interface IssuerHistoryPoint {
  date: string;
  totalSupplyUsd: number;
  usdtUsd: number;
  usdcUsd: number;
  usdsUsd: number;
  usdeUsd: number;
  otherUsd: number;
  hhi: number;
}

export interface IngestionRun {
  id: number;
  startedAt: string;
  completedAt: string;
  status: "ok" | "partial" | "failed";
  sourceSummary: {
    stablecoinAssetCount: number;
    historyDays: number;
    rpcOkCount: number;
    rpcStaleCount: number;
    rpcErrorCount: number;
    durationMs: number;
    notes: string[];
  };
  totalSupplyUsd: number;
  totalNetFlow30dUsd: number;
  hhi: number;
  chainsOk: number;
  chainsTotal: number;
}

export interface AutoTakeaway {
  id: string;
  label: string;
  headline: string;
  detail: string;
}

export interface DashboardSnapshot {
  run: IngestionRun;
  chains: ChainSupplyRow[];
  issuerMix: IssuerMixRow[];
  transferCosts: TransferCostRow[];
  issuerHistory: IssuerHistoryPoint[];
  takeaways: AutoTakeaway[];
}
