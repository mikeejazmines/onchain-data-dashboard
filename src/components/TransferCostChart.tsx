"use client";

import { useMemo, useState } from "react";
import { formatBps, formatFeeUsd } from "@/lib/format";
import type { TransferCostRow } from "@/lib/schemas";
import { SegmentedControl } from "./SegmentedControl";

type ScaleMode = "log" | "linear";
type UnitMode = "usd" | "bps";

const SCALE_OPTIONS = [
  { value: "log", label: "Log scale" },
  { value: "linear", label: "Linear scale" },
] as const;

const UNIT_OPTIONS = [
  { value: "usd", label: "USD fee" },
  { value: "bps", label: "% of $100 (bps)" },
] as const;

interface TransferCostChartProps {
  transferCosts: TransferCostRow[];
}

export function TransferCostChart({ transferCosts }: TransferCostChartProps) {
  const [scale, setScale] = useState<ScaleMode>("log");
  const [unit, setUnit] = useState<UnitMode>("usd");

  const sorted = useMemo(() => {
    return [...transferCosts].sort((a, b) => {
      const av = a.estimatedFeeUsd ?? Number.POSITIVE_INFINITY;
      const bv = b.estimatedFeeUsd ?? Number.POSITIVE_INFINITY;
      return av - bv;
    });
  }, [transferCosts]);

  const validFees = useMemo(
    () =>
      sorted
        .map((r) => r.estimatedFeeUsd)
        .filter((v): v is number => v !== null && v > 0),
    [sorted]
  );

  const maxFee = Math.max(...validFees, 0.01);
  const minLogFloor = Math.min(...validFees, 0.00005) / 2;

  function computeBarWidthPct(feeUsd: number | null): number {
    if (feeUsd === null || feeUsd <= 0) return 0;
    if (scale === "linear") {
      return Math.max((feeUsd / maxFee) * 100, 1.5);
    }
    const logMin = Math.log10(minLogFloor);
    const logMax = Math.log10(maxFee);
    const ratio = (Math.log10(feeUsd) - logMin) / Math.max(logMax - logMin, 0.01);
    return Math.max(Math.min(ratio * 100, 100), 3);
  }

  return (
    <section
      id="costs"
      className="scroll-mt-20 border-t border-[#dce1e8] pt-8"
      aria-labelledby="costs-heading"
    >
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div className="max-w-[62ch]">
          <h2
            id="costs-heading"
            className="text-[20px] font-semibold tracking-[-0.015em] text-[#11161d]"
          >
            Cost to send $100 across settlement rails
          </h2>
          <p className="mt-1 text-[14px] text-[#4a5565]">
            Estimated fee for one standard USD stablecoin transfer from live RPC
            gas snapshots. Log scale reveals sub-cent L2 and Alt-VM spread alongside
            higher-fee rails.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <SegmentedControl
            ariaLabel="Chart scale"
            options={SCALE_OPTIONS}
            value={scale}
            onChange={setScale}
          />
          <SegmentedControl
            ariaLabel="Fee display unit"
            options={UNIT_OPTIONS}
            value={unit}
            onChange={setUnit}
          />
        </div>
      </div>

      <div className="mt-5 border border-[#dce1e8] bg-white">
        <div className="divide-y divide-[#eef1f5]">
          {sorted.map((row) => {
            const widthPct = computeBarWidthPct(row.estimatedFeeUsd);
            const isOutlier =
              row.estimatedFeeUsd !== null && row.estimatedFeeUsd >= 0.25;
            const isUnavailable = row.estimatedFeeUsd === null;

            return (
              <div
                key={row.chainSlug}
                className="grid grid-cols-1 gap-2 px-4 py-3 sm:grid-cols-[150px_1fr_190px] sm:items-center sm:gap-4"
              >
                <div className="flex items-baseline justify-between sm:block">
                  <div className="font-medium text-[#11161d]">
                    {row.chainName}
                  </div>
                  <div className="tabular-nums text-[13px] text-[#647082]">
                    {row.gasPriceRaw !== null
                      ? `${row.gasPriceRaw < 1 ? row.gasPriceRaw.toFixed(4) : row.gasPriceRaw.toLocaleString("en-US", { maximumFractionDigits: 2 })} ${row.gasUnitLabel}`
                      : "RPC unavailable"}
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <div className="h-[14px] flex-1 bg-[#f3f5f8]">
                    {!isUnavailable && (
                      <div
                        className={`h-full transition-[width] duration-200 ${
                          row.status === "stale"
                            ? "bg-[#94a3b8]"
                            : isOutlier
                              ? "bg-[#b45309]"
                              : "bg-[#1d4ed8]"
                        }`}
                        style={{ width: `${widthPct}%` }}
                      />
                    )}
                  </div>
                </div>

                <div className="tabular-nums flex items-baseline justify-between text-[14px] sm:justify-end sm:gap-3">
                  {isUnavailable ? (
                    <span className="text-[13px] font-medium text-[#b91c1c]">
                      Unavailable (RPC error)
                    </span>
                  ) : (
                    <>
                      <span className="font-semibold text-[#11161d]">
                        {unit === "usd"
                          ? formatFeeUsd(row.estimatedFeeUsd!)
                          : formatBps(row.costPer100UsdBps)}
                      </span>
                      <span className="text-[13px] text-[#647082]">
                        {unit === "usd"
                          ? formatBps(row.costPer100UsdBps)
                          : formatFeeUsd(row.estimatedFeeUsd!)}
                      </span>
                      {row.status === "stale" && (
                        <span className="text-[13px] font-medium text-[#b45309]">
                          stale
                        </span>
                      )}
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <div className="border-t border-[#dce1e8] bg-[#f8f9fb] px-4 py-2.5 text-[13px] text-[#4a5565]">
          Transfer cost estimates use live chain gas parameters and native token
          spot prices. Tron reflects unstaked TRX energy burn (wallets with staked
          energy pay near zero); EVM L2 rows measure L2 execution gas and omit L1
          blob posting variance.
        </div>
      </div>
    </section>
  );
}
