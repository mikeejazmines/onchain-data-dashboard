"use client";

import { useMemo, useState } from "react";
import {
  ISSUER_BUCKETS,
  ISSUER_DISPLAY_NAMES,
  type IssuerBucket,
} from "@/lib/chains";
import { formatPct, formatUsdCompact } from "@/lib/format";
import type { ChainSupplyRow, IssuerMixRow } from "@/lib/schemas";

export const ISSUER_COLORS: Record<IssuerBucket, string> = {
  USDT: "#0d6e64",
  USDC: "#1b4fd8",
  "DAI/USDS": "#c2571a",
  USDe: "#5b3e96",
  Other: "#8e98a8",
};

interface IssuerMatrixChartProps {
  chains: ChainSupplyRow[];
  issuerMix: IssuerMixRow[];
}

export function IssuerMatrixChart({
  chains,
  issuerMix,
}: IssuerMatrixChartProps) {
  const [focusedIssuer, setFocusedIssuer] = useState<IssuerBucket | null>(null);
  const [selectedSlug, setSelectedSlug] = useState<string>(
    chains[0]?.chainSlug ?? "ethereum"
  );

  const { mixByChain, globalTotals, grandTotal } = useMemo(() => {
    const map = new Map<string, Map<IssuerBucket, IssuerMixRow>>();
    const totals: Record<IssuerBucket, number> = {
      USDT: 0,
      USDC: 0,
      "DAI/USDS": 0,
      USDe: 0,
      Other: 0,
    };
    let grand = 0;

    for (const row of issuerMix) {
      let chainMap = map.get(row.chainSlug);
      if (!chainMap) {
        chainMap = new Map();
        map.set(row.chainSlug, chainMap);
      }
      chainMap.set(row.issuerSymbol, row);
      totals[row.issuerSymbol] += row.supplyUsd;
      grand += row.supplyUsd;
    }
    return { mixByChain: map, globalTotals: totals, grandTotal: grand };
  }, [issuerMix]);

  const activeChain =
    chains.find((c) => c.chainSlug === selectedSlug) ?? chains[0];
  const activeMix = activeChain ? mixByChain.get(activeChain.chainSlug) : null;

  return (
    <section
      id="mix"
      className="scroll-mt-20"
      aria-labelledby="mix-heading"
    >
      <div className="border-t-2 border-[#111722] bg-white shadow-[0_1px_3px_rgba(17,23,34,0.05)]">
        <div className="flex flex-col gap-4 border-b border-[#e6e2d8] px-5 py-5 md:flex-row md:items-end md:justify-between">
          <div className="max-w-[60ch]">
            <h2
              id="mix-heading"
              className="font-editorial text-[24px] leading-tight font-semibold tracking-[-0.015em] text-[#141923]"
            >
              Chain by issuer specialization
            </h2>
            <p className="mt-1.5 text-[14px] text-[#485262]">
              Composition of each settlement rail&apos;s USD supply. The dashed
              centerline marks 50% majority dominance; click an issuer below to
              spotlight its footprint across rails.
            </p>
          </div>

          <button
            type="button"
            onClick={() => setFocusedIssuer(null)}
            className={`cursor-pointer self-start rounded-[4px] border px-3 py-1.5 text-[13px] font-medium transition-colors duration-150 md:self-auto ${
              focusedIssuer === null
                ? "border-[#111722] bg-[#111722] text-white"
                : "border-[#d6d0c4] bg-[#f8f6f1] text-[#485262] hover:text-[#141923]"
            }`}
          >
            {focusedIssuer === null ? "Showing all issuers" : "Reset spotlight"}
          </button>
        </div>

        {/* Interactive Global Share Ribbon */}
        <div
          role="group"
          aria-label="Spotlight an issuer"
          className="grid grid-cols-2 divide-x divide-y divide-[#e6e2d8] border-b border-[#e6e2d8] bg-[#faf8f4] sm:grid-cols-5 sm:divide-y-0"
        >
          {ISSUER_BUCKETS.map((bucket) => {
            const share =
              grandTotal > 0 ? (globalTotals[bucket] / grandTotal) * 100 : 0;
            const active = focusedIssuer === bucket;
            const dimmed = focusedIssuer !== null && !active;

            return (
              <button
                key={bucket}
                type="button"
                aria-pressed={active}
                onClick={() =>
                  setFocusedIssuer((prev) => (prev === bucket ? null : bucket))
                }
                className={`cursor-pointer px-4 py-3 text-left transition-colors duration-150 ${
                  active
                    ? "bg-white"
                    : "hover:bg-white/80"
                }`}
                style={{ opacity: dimmed ? 0.55 : 1 }}
              >
                <div className="flex items-center gap-2">
                  <span
                    className="h-2.5 w-2.5 shrink-0"
                    style={{ backgroundColor: ISSUER_COLORS[bucket] }}
                    aria-hidden="true"
                  />
                  <span className="text-[13px] font-semibold text-[#141923]">
                    {bucket}
                  </span>
                </div>
                <div className="tabular-nums mt-1 flex items-baseline gap-2">
                  <span className="text-[18px] font-semibold text-[#141923]">
                    {formatPct(share, 1)}
                  </span>
                  <span className="text-[13px] text-[#646e7d]">
                    {formatUsdCompact(globalTotals[bucket])}
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        <div className="divide-y divide-[#efece4]">
          {chains.map((chain) => {
            const rowMix = mixByChain.get(chain.chainSlug);
            const isSelected = activeChain?.chainSlug === chain.chainSlug;

            return (
              <div
                key={chain.chainSlug}
                tabIndex={0}
                role="button"
                onMouseEnter={() => setSelectedSlug(chain.chainSlug)}
                onFocus={() => setSelectedSlug(chain.chainSlug)}
                onClick={() => setSelectedSlug(chain.chainSlug)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setSelectedSlug(chain.chainSlug);
                  }
                }}
                className={`grid cursor-pointer grid-cols-1 gap-2 px-5 py-3 transition-colors duration-150 outline-none sm:grid-cols-[155px_1fr_145px] sm:items-center sm:gap-5 ${
                  isSelected ? "bg-[#f5f2eb]" : "hover:bg-[#faf8f4]"
                }`}
              >
                <div className="flex items-baseline justify-between sm:block">
                  <div className="font-medium text-[#141923]">
                    {chain.chainName}
                  </div>
                  <div className="tabular-nums text-[13px] text-[#646e7d]">
                    {formatUsdCompact(chain.supplyUsd)}
                  </div>
                </div>

                <div
                  className="relative flex h-[28px] w-full overflow-hidden bg-[#ebe7de]"
                  aria-label={`${chain.chainName} issuer breakdown`}
                >
                  {ISSUER_BUCKETS.map((bucket) => {
                    const entry = rowMix?.get(bucket);
                    const pct = entry?.chainSharePct ?? 0;
                    if (pct <= 0.05) return null;
                    const dimmed =
                      focusedIssuer !== null && focusedIssuer !== bucket;

                    return (
                      <div
                        key={bucket}
                        title={`${ISSUER_DISPLAY_NAMES[bucket]}: ${formatPct(pct, 1)} (${formatUsdCompact(entry?.supplyUsd ?? 0)})`}
                        className="flex h-full items-center justify-center overflow-hidden border-r border-white/70 last:border-r-0 transition-opacity duration-150"
                        style={{
                          width: `${pct}%`,
                          backgroundColor: ISSUER_COLORS[bucket],
                          opacity: dimmed ? 0.16 : 1,
                        }}
                      >
                        {pct >= 12 && !dimmed && (
                          <span
                            className="tabular-nums relative z-10 px-1.5 text-[13px] font-semibold text-white"
                            style={{ backgroundColor: ISSUER_COLORS[bucket] }}
                          >
                            {Math.round(pct)}%
                          </span>
                        )}
                      </div>
                    );
                  })}
                  {/* 50% majority reference hairline */}
                  <div
                    className="pointer-events-none absolute top-0 bottom-0 left-1/2 z-0 w-[1px] border-l border-dashed border-white/75"
                    aria-hidden="true"
                  />
                </div>

                <div className="tabular-nums flex items-baseline justify-between text-[13px] sm:justify-end sm:gap-2">
                  <span className="text-[#485262]">{chain.dominantIssuer}</span>
                  <span className="font-semibold text-[#141923]">
                    {formatPct(chain.dominantIssuerSharePct, 1)}
                  </span>
                </div>
              </div>
            );
          })}
        </div>

        {activeChain && activeMix && (
          <div className="border-t border-[#e6e2d8] bg-[#f8f6f1] px-5 py-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[13px]">
              <span className="font-semibold text-[#141923]">
                {activeChain.chainName} breakdown (
                <span className="tabular-nums">
                  {formatUsdCompact(activeChain.supplyUsd)}
                </span>
                )
              </span>
              <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
                {ISSUER_BUCKETS.map((bucket) => {
                  const row = activeMix.get(bucket);
                  return (
                    <span
                      key={bucket}
                      className="inline-flex items-center gap-1.5 text-[#485262]"
                    >
                      <span
                        className="inline-block h-2 w-2"
                        style={{ backgroundColor: ISSUER_COLORS[bucket] }}
                        aria-hidden="true"
                      />
                      <span>{bucket}:</span>
                      <span className="tabular-nums font-medium text-[#141923]">
                        {formatPct(row?.chainSharePct ?? 0, 1)}
                      </span>
                      <span className="tabular-nums text-[#646e7d]">
                        ({formatUsdCompact(row?.supplyUsd ?? 0)})
                      </span>
                    </span>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
