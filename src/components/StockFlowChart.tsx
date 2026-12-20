"use client";

import { useMemo, useState } from "react";
import type { ChainCategory, IssuerBucket } from "@/lib/chains";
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
  { value: "flow30d", label: "30d flow ($)" },
  { value: "supply", label: "Supply" },
  { value: "flowPct", label: "30d %" },
] as const;

const ISSUER_DOT_COLORS: Record<IssuerBucket, string> = {
  USDT: "#0d6e64",
  USDC: "#1b4fd8",
  "DAI/USDS": "#c2571a",
  USDe: "#5b3e96",
  Other: "#646e7d",
};

interface StockFlowChartProps {
  chains: ChainSupplyRow[];
}

export function StockFlowChart({ chains }: StockFlowChartProps) {
  const [category, setCategory] = useState<CategoryFilter>("All");
  const [sortBy, setSortBy] = useState<SortKey>("flow30d");
  const [selectedSlug, setSelectedSlug] = useState<string>(
    chains[0]?.chainSlug ?? "ethereum"
  );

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

  const maxAbsFlow = useMemo(
    () => Math.max(...visibleChains.map((c) => Math.abs(c.netFlow30dUsd)), 1),
    [visibleChains]
  );

  const activeRow = useMemo(() => {
    return (
      visibleChains.find((c) => c.chainSlug === selectedSlug) ??
      visibleChains[0] ??
      null
    );
  }, [selectedSlug, visibleChains]);

  // Quadrant SVG geometry
  const svgW = 580;
  const svgH = 390;
  const padL = 54;
  const padR = 30;
  const padT = 26;
  const padB = 42;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;

  const { logMin, logMax, yMin, yMax } = useMemo(() => {
    const supplies = chains.map((c) => Math.max(c.supplyUsd, 1e8));
    const minS = Math.min(...supplies, 4e8);
    const maxS = Math.max(...supplies, 1.5e11);
    const lMin = Math.floor(Math.log10(minS) * 2) / 2 - 0.15;
    const lMax = Math.ceil(Math.log10(maxS) * 2) / 2 + 0.15;

    const pcts = chains.map((c) => c.flow30dPct ?? 0);
    const minP = Math.min(...pcts, -15);
    const maxP = Math.max(...pcts, 15);
    return {
      logMin: lMin,
      logMax: lMax,
      yMin: Math.floor((minP - 5) / 10) * 10,
      yMax: Math.ceil((maxP + 5) / 10) * 10,
    };
  }, [chains]);

  const xForSupply = (supply: number) => {
    const lv = Math.log10(Math.max(supply, 1e8));
    return padL + ((lv - logMin) / Math.max(logMax - logMin, 0.5)) * plotW;
  };

  const yForPct = (pct: number) =>
    padT + plotH - ((pct - yMin) / Math.max(yMax - yMin, 1)) * plotH;

  const radiusForSupply = (supply: number) => {
    const norm = Math.sqrt(Math.max(supply, 1e8) / 1.4e11);
    return Math.max(6, Math.min(24, 6 + norm * 20));
  };

  const xTicks = [5e8, 1e9, 5e9, 1e10, 5e10, 1.5e11].filter(
    (v) => Math.log10(v) >= logMin && Math.log10(v) <= logMax
  );

  const yTicks = useMemo(() => {
    const ticks: number[] = [];
    const span = yMax - yMin;
    const step = span > 60 ? 20 : 10;
    for (let v = yMin; v <= yMax; v += step) {
      ticks.push(v);
    }
    if (!ticks.includes(0)) ticks.push(0);
    return ticks.sort((a, b) => a - b);
  }, [yMin, yMax]);

  const zeroY = yForPct(0);

  // Subtle label offset map to avoid overlaps on dense clusters
  const labelOffset = (slug: string, r: number): { dx: number; dy: number; anchor: "start" | "end" | "middle" } => {
    switch (slug) {
      case "ethereum":
        return { dx: 0, dy: -(r + 7), anchor: "middle" };
      case "tron":
        return { dx: 0, dy: r + 14, anchor: "middle" };
      case "bsc":
        return { dx: 4, dy: -(r + 6), anchor: "start" };
      case "solana":
        return { dx: r + 7, dy: 9, anchor: "start" };
      case "arbitrum":
        return { dx: r + 7, dy: 4, anchor: "start" };
      case "polygon":
        return { dx: 0, dy: r + 14, anchor: "middle" };
      case "base":
        return { dx: 0, dy: -(r + 7), anchor: "middle" };
      case "avalanche":
        return { dx: 0, dy: -(r + 8), anchor: "middle" };
      case "sui":
        return { dx: 0, dy: r + 14, anchor: "middle" };
      case "optimism":
        return { dx: r + 7, dy: 4, anchor: "start" };
      default:
        return { dx: r + 6, dy: 4, anchor: "start" };
    }
  };

  const visibleSet = useMemo(
    () => new Set(visibleChains.map((c) => c.chainSlug)),
    [visibleChains]
  );

  return (
    <section
      id="flows"
      className="scroll-mt-20 pt-2"
      aria-labelledby="flows-heading"
    >
      <div className="border-t-2 border-[#111722] bg-white shadow-[0_1px_3px_rgba(17,23,34,0.05)]">
        <div className="flex flex-col gap-4 border-b border-[#e6e2d8] px-5 py-5 md:flex-row md:items-end md:justify-between">
          <div className="max-w-[60ch]">
            <h2
              id="flows-heading"
              className="font-editorial text-[24px] leading-tight font-semibold tracking-[-0.015em] text-[#141923]"
            >
              Supply stock vs. 30-day momentum
            </h2>
            <p className="mt-1.5 text-[14px] text-[#485262]">
              Rail size (log USD supply) plotted against 30-day percentage growth.
              Bubbles are colored by dominant issuer and linked to the flow ledger.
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
              ariaLabel="Sort flow ledger"
              options={SORT_OPTIONS}
              value={sortBy}
              onChange={setSortBy}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 divide-y divide-[#e6e2d8] lg:grid-cols-12 lg:divide-x lg:divide-y-0">
          {/* Left: Interactive Quadrant Bubble Plot */}
          <div className="p-4 sm:p-5 lg:col-span-7">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-[13px] text-[#485262]">
              <div className="flex flex-wrap items-center gap-4">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#0d6e64]" aria-hidden="true" />
                  USDT-led
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#1b4fd8]" aria-hidden="true" />
                  USDC-led
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#646e7d]" aria-hidden="true" />
                  Diversified / Other
                </span>
              </div>
              <span className="text-[#646e7d]">Area = supply</span>
            </div>

            <svg
              viewBox={`0 0 ${svgW} ${svgH}`}
              className="block w-full select-none"
              role="img"
              aria-label="Scatter plot of stablecoin supply (log scale) versus 30-day percentage net flow across 10 chains"
            >
              {/* Subtle expansion vs contraction bands */}
              <rect
                x={padL}
                y={padT}
                width={plotW}
                height={Math.max(0, zeroY - padT)}
                fill="#0d6e64"
                fillOpacity="0.035"
              />
              <rect
                x={padL}
                y={zeroY}
                width={plotW}
                height={Math.max(0, padT + plotH - zeroY)}
                fill="#b42318"
                fillOpacity="0.03"
              />

              {/* Quadrant region labels */}
              <text
                x={padL + 8}
                y={padT + 15}
                fontSize="11"
                fontWeight="600"
                fill="#0d6e64"
              >
                Expanding (net inflows)
              </text>
              <text
                x={padL + 8}
                y={padT + plotH - 8}
                fontSize="11"
                fontWeight="600"
                fill="#b42318"
              >
                Contracting (net outflows)
              </text>

              {/* Y gridlines */}
              {yTicks.map((v) => {
                const y = yForPct(v);
                const isZero = v === 0;
                return (
                  <g key={v}>
                    <line
                      x1={padL}
                      x2={padL + plotW}
                      y1={y}
                      y2={y}
                      stroke={isZero ? "#141923" : "#e6e2d8"}
                      strokeWidth={isZero ? "1.25" : "1"}
                      strokeDasharray={isZero ? "4 3" : undefined}
                    />
                    <text
                      x={padL - 8}
                      y={y + 4}
                      textAnchor="end"
                      fontSize="11"
                      fill={isZero ? "#141923" : "#646e7d"}
                      fontWeight={isZero ? "600" : "400"}
                      className="tabular-nums"
                    >
                      {v > 0 ? `+${v}%` : `${v}%`}
                    </text>
                  </g>
                );
              })}

              {/* X log gridlines */}
              {xTicks.map((v) => {
                const x = xForSupply(v);
                return (
                  <g key={v}>
                    <line
                      x1={x}
                      x2={x}
                      y1={padT}
                      y2={padT + plotH}
                      stroke="#ece8df"
                      strokeWidth="1"
                    />
                    <text
                      x={x}
                      y={svgH - 20}
                      textAnchor="middle"
                      fontSize="11"
                      fill="#646e7d"
                      className="tabular-nums"
                    >
                      {formatUsdCompact(v).replace(".00", "").replace(".0", "")}
                    </text>
                  </g>
                );
              })}

              <text
                x={padL + plotW / 2}
                y={svgH - 4}
                textAnchor="middle"
                fontSize="11"
                fill="#485262"
              >
                Circulating USD supply (log scale)
              </text>

              {/* Bubbles sorted largest first so smaller rails remain clickable */}
              {[...chains]
                .sort((a, b) => b.supplyUsd - a.supplyUsd)
                .map((row) => {
                  const cx = xForSupply(row.supplyUsd);
                  const cy = yForPct(row.flow30dPct ?? 0);
                  const r = radiusForSupply(row.supplyUsd);
                  const isVisible = visibleSet.has(row.chainSlug);
                  const isSelected = activeRow?.chainSlug === row.chainSlug;
                  const fill = ISSUER_DOT_COLORS[row.dominantIssuer];
                  const off = labelOffset(row.chainSlug, r);

                  return (
                    <g
                      key={row.chainSlug}
                      className="cursor-pointer transition-opacity duration-150"
                      style={{ opacity: isVisible ? 1 : 0.14 }}
                      onMouseEnter={() => isVisible && setSelectedSlug(row.chainSlug)}
                      onClick={() => isVisible && setSelectedSlug(row.chainSlug)}
                    >
                      {isSelected && (
                        <circle
                          cx={cx}
                          cy={cy}
                          r={r + 4.5}
                          fill="none"
                          stroke="#111722"
                          strokeWidth="1.75"
                        />
                      )}
                      <circle
                        cx={cx}
                        cy={cy}
                        r={r}
                        fill={fill}
                        fillOpacity={isSelected ? "0.95" : "0.82"}
                        stroke="#ffffff"
                        strokeWidth="1.5"
                      />
                      <text
                        x={cx + off.dx}
                        y={cy + off.dy}
                        textAnchor={off.anchor}
                        fontSize="11.5"
                        fontWeight={isSelected ? "700" : "500"}
                        fill={isSelected ? "#111722" : "#374151"}
                      >
                        {row.chainName}
                      </text>
                    </g>
                  );
                })}
            </svg>
          </div>

          {/* Right: Linked Compact Ranked Ledger */}
          <div className="flex flex-col justify-between lg:col-span-5">
            <div className="divide-y divide-[#efece4]">
              <div className="grid grid-cols-[1fr_76px_118px] items-center bg-[#f8f6f1] px-4 py-2 text-[13px] font-medium text-[#485262]">
                <span>Rail</span>
                <span className="text-right">Supply</span>
                <span className="text-right">30d net flow</span>
              </div>
              {visibleChains.map((row) => {
                const isSelected = activeRow?.chainSlug === row.chainSlug;
                const isPositive = row.netFlow30dUsd >= 0;
                const barWidth = Math.max(
                  (Math.abs(row.netFlow30dUsd) / maxAbsFlow) * 100,
                  4
                );

                return (
                  <button
                    key={row.chainSlug}
                    type="button"
                    onMouseEnter={() => setSelectedSlug(row.chainSlug)}
                    onFocus={() => setSelectedSlug(row.chainSlug)}
                    onClick={() => setSelectedSlug(row.chainSlug)}
                    className={`grid w-full cursor-pointer grid-cols-[1fr_76px_118px] items-center gap-2 px-4 py-2.5 text-left transition-colors duration-150 ${
                      isSelected
                        ? "bg-[#f2efe8]"
                        : "bg-white hover:bg-[#faf8f4]"
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span
                          className="h-2 w-2 shrink-0 rounded-full"
                          style={{
                            backgroundColor:
                              ISSUER_DOT_COLORS[row.dominantIssuer],
                          }}
                          aria-hidden="true"
                        />
                        <span className="truncate font-medium text-[#141923]">
                          {row.chainName}
                        </span>
                      </div>
                      <div className="mt-0.5 pl-4 text-[13px] text-[#646e7d]">
                        {row.category} · {formatSignedPct(row.flow30dPct, 1)}
                      </div>
                    </div>

                    <div className="tabular-nums text-right text-[13px] font-medium text-[#141923]">
                      {formatUsdCompact(row.supplyUsd)}
                    </div>

                    <div className="text-right">
                      <div
                        className={`tabular-nums text-[13px] font-semibold ${
                          isPositive ? "text-[#0d6e64]" : "text-[#b42318]"
                        }`}
                      >
                        {formatSignedUsdCompact(row.netFlow30dUsd)}
                      </div>
                      <div className="mt-1 ml-auto h-[4px] w-[72px] bg-[#ebe7de]">
                        <div
                          className={`ml-auto h-full ${
                            isPositive ? "bg-[#0d6e64]" : "bg-[#b42318]"
                          }`}
                          style={{ width: `${barWidth}%` }}
                        />
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {activeRow && (
          <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 border-t border-[#e6e2d8] bg-[#f8f6f1] px-5 py-3 text-[13px] text-[#485262]">
            <div>
              <strong className="font-semibold text-[#141923]">
                {activeRow.chainName}
              </strong>{" "}
              holds{" "}
              <span className="tabular-nums font-semibold text-[#141923]">
                {formatPct(activeRow.shareOfTotalPct, 1)}
              </span>{" "}
              of tracked supply ({formatUsdCompact(activeRow.supplyUsd)}; 7d net:{" "}
              <span
                className={`tabular-nums font-medium ${
                  activeRow.netFlow7dUsd >= 0
                    ? "text-[#0d6e64]"
                    : "text-[#b42318]"
                }`}
              >
                {formatSignedUsdCompact(activeRow.netFlow7dUsd)}
              </span>
              ).
            </div>
            <div>
              Lead issuer:{" "}
              <strong className="font-semibold text-[#141923]">
                {activeRow.dominantIssuer}
              </strong>{" "}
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
