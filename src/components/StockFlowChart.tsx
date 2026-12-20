"use client";

import { useMemo, useState } from "react";
import type { ChainCategory } from "@/lib/chains";
import {
  formatPct,
  formatSignedPct,
  formatSignedUsdCompact,
  formatUsdCompact,
} from "@/lib/format";
import type { ChainSupplyRow } from "@/lib/schemas";
import { SegmentedControl } from "./SegmentedControl";

type CategoryFilter = "All" | ChainCategory;
type SortKey = "flow30d" | "supply" | "flowPct";

const CATEGORY_OPTIONS = [
  { value: "All", label: "All rails" },
  { value: "L1", label: "L1" },
  { value: "EVM L2", label: "EVM L2" },
  { value: "Alt-VM", label: "Alt-VM" },
] as const;

const SORT_OPTIONS = [
  { value: "flow30d", label: "30d net flow" },
  { value: "supply", label: "Total supply" },
  { value: "flowPct", label: "30d % change" },
] as const;

interface StockFlowChartProps {
  chains: ChainSupplyRow[];
}

export function StockFlowChart({ chains }: StockFlowChartProps) {
  const [category, setCategory] = useState<CategoryFilter>("All");
  const [sortBy, setSortBy] = useState<SortKey>("flow30d");
  const [selectedSlug, setSelectedSlug] = useState<string | null>(null);

  const visibleChains = useMemo(() => {
    const filtered =
      category === "All"
        ? chains
        : chains.filter((c) => c.category === category);

    return [...filtered].sort((a, b) => {
      if (sortBy === "supply") return b.supplyUsd - a.supplyUsd;
      if (sortBy === "flowPct") {
        return (b.flow30dPct ?? -Infinity) - (a.flow30dPct ?? -Infinity);
      }
      return b.netFlow30dUsd - a.netFlow30dUsd;
    });
  }, [chains, category, sortBy]);

  const maxSupply = useMemo(
    () => Math.max(...visibleChains.map((c) => c.supplyUsd), 1),
    [visibleChains]
  );

  const maxAbsFlow = useMemo(
    () => Math.max(...visibleChains.map((c) => Math.abs(c.netFlow30dUsd)), 1),
    [visibleChains]
  );

  const activeRow = useMemo(() => {
    if (!selectedSlug) return visibleChains[0] ?? null;
    return (
      visibleChains.find((c) => c.chainSlug === selectedSlug) ??
      visibleChains[0] ??
      null
    );
  }, [selectedSlug, visibleChains]);

  return (
    <section
      id="flows"
      className="scroll-mt-20 border-t border-[#dce1e8] pt-8"
      aria-labelledby="flows-heading"
    >
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div className="max-w-[62ch]">
          <h2
            id="flows-heading"
            className="text-[20px] font-semibold tracking-[-0.015em] text-[#11161d]"
          >
            Supply stock vs. 30-day net flows by rail
          </h2>
          <p className="mt-1 text-[14px] text-[#4a5565]">
            Total circulating USD stablecoins compared against 30-day net mint and
            bridge movement. Inflows extend right in teal; contractions extend left
            in crimson.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <SegmentedControl
            ariaLabel="Filter rails by category"
            options={CATEGORY_OPTIONS}
            value={category}
            onChange={setCategory}
          />
          <SegmentedControl
            ariaLabel="Sort rails"
            options={SORT_OPTIONS}
            value={sortBy}
            onChange={setSortBy}
          />
        </div>
      </div>

      <div className="mt-5 overflow-x-auto border border-[#dce1e8] bg-white">
        <table className="w-full min-w-[700px] border-collapse text-left">
          <thead>
            <tr className="border-b border-[#dce1e8] bg-[#f8f9fb] text-[13px] font-medium text-[#4a5565]">
              <th className="py-2.5 pl-4 pr-3 font-medium">Settlement rail</th>
              <th className="w-[24%] px-3 py-2.5 font-medium">
                Circulating supply
              </th>
              <th className="w-[30%] px-3 py-2.5 text-center font-medium">
                30-day net flow (USD)
              </th>
              <th className="px-3 py-2.5 text-right font-medium">30d change</th>
              <th className="py-2.5 pl-3 pr-4 text-right font-medium">
                7d net flow
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#eef1f5]">
            {visibleChains.map((row) => {
              const supplyPctWidth = Math.max(
                (row.supplyUsd / maxSupply) * 100,
                row.supplyUsd > 0 ? 1.5 : 0
              );
              const flowHalfWidth = Math.min(
                (Math.abs(row.netFlow30dUsd) / maxAbsFlow) * 50,
                50
              );
              const isPositive = row.netFlow30dUsd >= 0;
              const isSelected = activeRow?.chainSlug === row.chainSlug;

              return (
                <tr
                  key={row.chainSlug}
                  tabIndex={0}
                  onMouseEnter={() => setSelectedSlug(row.chainSlug)}
                  onFocus={() => setSelectedSlug(row.chainSlug)}
                  onClick={() => setSelectedSlug(row.chainSlug)}
                  className={`cursor-pointer transition-colors duration-150 outline-none ${
                    isSelected ? "bg-[#f4f7fb]" : "hover:bg-[#f9fafb]"
                  }`}
                >
                  <td className="py-3 pl-4 pr-3">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="font-medium text-[#11161d]">
                        {row.chainName}
                      </span>
                      <span className="text-[13px] text-[#647082]">
                        {row.category}
                      </span>
                    </div>
                  </td>

                  <td className="px-3 py-3">
                    <div className="flex items-center gap-3">
                      <div className="h-[10px] flex-1 bg-[#eef1f5]">
                        <div
                          className="h-full bg-[#1d4ed8]"
                          style={{ width: `${supplyPctWidth}%` }}
                        />
                      </div>
                      <span className="tabular-nums w-[72px] text-right font-medium text-[#11161d]">
                        {formatUsdCompact(row.supplyUsd)}
                      </span>
                    </div>
                  </td>

                  <td className="px-3 py-3">
                    <div className="flex items-center gap-3">
                      <div className="relative h-[12px] flex-1 bg-[#f3f5f8]">
                        <div
                          className="absolute top-[-3px] bottom-[-3px] left-1/2 w-[1px] bg-[#94a3b8]"
                          aria-hidden="true"
                        />
                        {isPositive ? (
                          <div
                            className="absolute top-0 bottom-0 left-1/2 bg-[#0f766e]"
                            style={{ width: `${Math.max(flowHalfWidth, 1)}%` }}
                          />
                        ) : (
                          <div
                            className="absolute top-0 bottom-0 bg-[#b91c1c]"
                            style={{
                              left: `${50 - Math.max(flowHalfWidth, 1)}%`,
                              width: `${Math.max(flowHalfWidth, 1)}%`,
                            }}
                          />
                        )}
                      </div>
                      <span
                        className={`tabular-nums w-[78px] text-right font-medium ${
                          isPositive ? "text-[#0f766e]" : "text-[#b91c1c]"
                        }`}
                      >
                        {formatSignedUsdCompact(row.netFlow30dUsd)}
                      </span>
                    </div>
                  </td>

                  <td
                    className={`tabular-nums px-3 py-3 text-right ${
                      (row.flow30dPct ?? 0) >= 0
                        ? "text-[#0f766e]"
                        : "text-[#b91c1c]"
                    }`}
                  >
                    {formatSignedPct(row.flow30dPct, 1)}
                  </td>

                  <td
                    className={`tabular-nums py-3 pl-3 pr-4 text-right ${
                      row.netFlow7dUsd >= 0
                        ? "text-[#0f766e]"
                        : "text-[#b91c1c]"
                    }`}
                  >
                    {formatSignedUsdCompact(row.netFlow7dUsd)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>

        {activeRow && (
          <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 border-t border-[#dce1e8] bg-[#f8f9fb] px-4 py-2.5 text-[13px] text-[#4a5565]">
            <div>
              <span className="font-semibold text-[#11161d]">
                {activeRow.chainName}
              </span>{" "}
              holds{" "}
              <span className="tabular-nums font-medium text-[#11161d]">
                {formatPct(activeRow.shareOfTotalPct, 1)}
              </span>{" "}
              of tracked USD supply (30d prior:{" "}
              <span className="tabular-nums">
                {formatUsdCompact(activeRow.supplyPrev30dUsd)}
              </span>
              ).
            </div>
            <div>
              Lead issuer:{" "}
              <span className="font-medium text-[#11161d]">
                {activeRow.dominantIssuer}
              </span>{" "}
              <span className="tabular-nums">
                ({formatPct(activeRow.dominantIssuerSharePct, 1)} of rail)
              </span>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
