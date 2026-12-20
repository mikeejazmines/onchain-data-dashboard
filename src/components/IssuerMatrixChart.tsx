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
  USDT: "#0f766e",
  USDC: "#1d4ed8",
  "DAI/USDS": "#b45309",
  USDe: "#4f46e5",
  Other: "#94a3b8",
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

  const mixByChain = useMemo(() => {
    const map = new Map<string, Map<IssuerBucket, IssuerMixRow>>();
    for (const row of issuerMix) {
      let chainMap = map.get(row.chainSlug);
      if (!chainMap) {
        chainMap = new Map();
        map.set(row.chainSlug, chainMap);
      }
      chainMap.set(row.issuerSymbol, row);
    }
    return map;
  }, [issuerMix]);

  const activeChain =
    chains.find((c) => c.chainSlug === selectedSlug) ?? chains[0];
  const activeMix = activeChain ? mixByChain.get(activeChain.chainSlug) : null;

  return (
    <section
      id="mix"
      className="scroll-mt-20 border-t border-[#dce1e8] pt-8"
      aria-labelledby="mix-heading"
    >
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div className="max-w-[62ch]">
          <h2
            id="mix-heading"
            className="text-[20px] font-semibold tracking-[-0.015em] text-[#11161d]"
          >
            Chain by issuer specialization
          </h2>
          <p className="mt-1 text-[14px] text-[#4a5565]">
            Share of each rail&apos;s USD stablecoin supply held by major issuers.
            Select an issuer below to spotlight its distribution across rails.
          </p>
        </div>

        <div
          role="group"
          aria-label="Spotlight an issuer"
          className="inline-flex flex-wrap items-center gap-1 rounded-[5px] border border-[#dce1e8] bg-[#eef1f5] p-[2px]"
        >
          <button
            type="button"
            onClick={() => setFocusedIssuer(null)}
            aria-pressed={focusedIssuer === null}
            className={`cursor-pointer rounded-[4px] px-2.5 py-1 text-[13px] font-medium transition-colors duration-150 ${
              focusedIssuer === null
                ? "bg-white text-[#11161d] shadow-[0_1px_2px_rgba(17,22,29,0.06)]"
                : "text-[#4a5565] hover:text-[#11161d]"
            }`}
          >
            All issuers
          </button>
          {ISSUER_BUCKETS.map((bucket) => {
            const active = focusedIssuer === bucket;
            return (
              <button
                key={bucket}
                type="button"
                onClick={() =>
                  setFocusedIssuer((prev) => (prev === bucket ? null : bucket))
                }
                aria-pressed={active}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-[4px] px-2.5 py-1 text-[13px] font-medium transition-colors duration-150 ${
                  active
                    ? "bg-white text-[#11161d] shadow-[0_1px_2px_rgba(17,22,29,0.06)]"
                    : "text-[#4a5565] hover:text-[#11161d]"
                }`}
              >
                <span
                  className="inline-block h-2.5 w-2.5 shrink-0"
                  style={{ backgroundColor: ISSUER_COLORS[bucket] }}
                  aria-hidden="true"
                />
                {bucket}
              </button>
            );
          })}
        </div>
      </div>

      <div className="mt-5 border border-[#dce1e8] bg-white">
        <div className="divide-y divide-[#eef1f5]">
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
                className={`grid cursor-pointer grid-cols-1 gap-2 px-4 py-3 transition-colors duration-150 outline-none sm:grid-cols-[150px_1fr_140px] sm:items-center sm:gap-4 ${
                  isSelected ? "bg-[#f4f7fb]" : "hover:bg-[#f9fafb]"
                }`}
              >
                <div className="flex items-baseline justify-between sm:block">
                  <div className="font-medium text-[#11161d]">
                    {chain.chainName}
                  </div>
                  <div className="tabular-nums text-[13px] text-[#647082]">
                    {formatUsdCompact(chain.supplyUsd)}
                  </div>
                </div>

                <div
                  className="flex h-[26px] w-full overflow-hidden bg-[#eef1f5]"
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
                        className="flex h-full items-center justify-center overflow-hidden border-r border-white/60 last:border-r-0 transition-opacity duration-150"
                        style={{
                          width: `${pct}%`,
                          backgroundColor: ISSUER_COLORS[bucket],
                          opacity: dimmed ? 0.18 : 1,
                        }}
                      >
                        {pct >= 13 && !dimmed && (
                          <span className="tabular-nums px-1 text-[13px] font-medium text-white">
                            {Math.round(pct)}%
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>

                <div className="tabular-nums flex items-baseline justify-between text-[13px] sm:justify-end sm:gap-2">
                  <span className="text-[#4a5565]">{chain.dominantIssuer}</span>
                  <span className="font-semibold text-[#11161d]">
                    {formatPct(chain.dominantIssuerSharePct, 1)}
                  </span>
                </div>
              </div>
            );
          })}
        </div>

        {activeChain && activeMix && (
          <div className="border-t border-[#dce1e8] bg-[#f8f9fb] px-4 py-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[13px]">
              <span className="font-semibold text-[#11161d]">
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
                      className="inline-flex items-center gap-1.5 text-[#4a5565]"
                    >
                      <span
                        className="inline-block h-2 w-2"
                        style={{ backgroundColor: ISSUER_COLORS[bucket] }}
                        aria-hidden="true"
                      />
                      <span>{bucket}:</span>
                      <span className="tabular-nums font-medium text-[#11161d]">
                        {formatPct(row?.chainSharePct ?? 0, 1)}
                      </span>
                      <span className="tabular-nums text-[#647082]">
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
