"use client";

import { useMemo, useState } from "react";
import { formatFeeUsd } from "@/lib/format";
import type { TransferCostRow } from "@/lib/schemas";
import { SegmentedControl } from "./SegmentedControl";

type ScaleMode = "log" | "linear";
type TransferAmountKey = "25" | "100" | "1000" | "10000";

const SCALE_OPTIONS = [
  { value: "log", label: "Log scale" },
  { value: "linear", label: "Linear scale" },
] as const;

const AMOUNT_OPTIONS = [
  { value: "25", label: "$25" },
  { value: "100", label: "$100" },
  { value: "1000", label: "$1,000" },
  { value: "10000", label: "$10,000" },
] as const;

interface TransferCostChartProps {
  transferCosts: TransferCostRow[];
}

function formatDragPct(feeUsd: number, amountUsd: number): string {
  const pct = (feeUsd / amountUsd) * 100;
  if (pct >= 0.1) return `${pct.toFixed(2)}%`;
  if (pct >= 0.001) return `${pct.toFixed(4)}%`;
  return "<0.001%";
}

export function TransferCostChart({ transferCosts }: TransferCostChartProps) {
  const [scale, setScale] = useState<ScaleMode>("log");
  const [amountKey, setAmountKey] = useState<TransferAmountKey>("100");
  const [hoveredSlug, setHoveredSlug] = useState<string | null>(null);

  const transferAmount = Number(amountKey);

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

  const maxFee = Math.max(...validFees, 0.05);

  // SVG lollipop geometry
  const rowH = 38;
  const padL = 112;
  const padR = 148;
  const padT = 26;
  const padB = 34;
  const svgW = 860;
  const plotW = svgW - padL - padR;
  const svgH = padT + sorted.length * rowH + padB;

  const logMin = -4.3; // ~$0.00005
  const logMax = Math.max(0.5, Math.ceil(Math.log10(maxFee) * 2) / 2);

  const xForFee = (feeUsd: number) => {
    if (scale === "linear") {
      return padL + (Math.min(feeUsd, maxFee) / maxFee) * plotW;
    }
    const lv = Math.log10(Math.max(feeUsd, 10 ** logMin));
    const ratio = (lv - logMin) / Math.max(logMax - logMin, 0.5);
    return padL + Math.max(0, Math.min(1, ratio)) * plotW;
  };

  const gridTicks = useMemo(() => {
    if (scale === "log") {
      return [0.0001, 0.001, 0.01, 0.1, 1, 10].filter(
        (v) => Math.log10(v) >= logMin && Math.log10(v) <= logMax + 0.05
      );
    }
    return [0, 0.25, 0.5, 0.75, 1].map((t) => t * maxFee);
  }, [scale, logMax, maxFee]);

  const activeRow =
    sorted.find((r) => r.chainSlug === hoveredSlug) ??
    sorted[sorted.length - 1] ??
    null;

  return (
    <section
      id="costs"
      className="scroll-mt-20"
      aria-labelledby="costs-heading"
    >
      <div className="border-t-2 border-[#111722] bg-white shadow-[0_1px_3px_rgba(17,23,34,0.05)]">
        <div className="flex flex-col gap-4 border-b border-[#e6e2d8] px-5 py-5 md:flex-row md:items-end md:justify-between">
          <div className="max-w-[60ch]">
            <h2
              id="costs-heading"
              className="font-editorial text-[24px] leading-tight font-semibold tracking-[-0.015em] text-[#141923]"
            >
              Transfer fee economics across rails
            </h2>
            <p className="mt-1.5 text-[14px] text-[#485262]">
              Live RPC-observed cost for one standard USD stablecoin transfer,
              sorted cheapest to priciest. Adjust transfer size to compare fee drag
              as a share of payment value.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <SegmentedControl
              ariaLabel="Transfer amount"
              options={AMOUNT_OPTIONS}
              value={amountKey}
              onChange={setAmountKey}
            />
            <SegmentedControl
              ariaLabel="Chart scale"
              options={SCALE_OPTIONS}
              value={scale}
              onChange={setScale}
            />
          </div>
        </div>

        <div className="overflow-x-auto px-3 py-4 sm:px-5">
          <svg
            viewBox={`0 0 ${svgW} ${svgH}`}
            className="block w-full min-w-[640px] select-none"
            role="img"
            aria-label={`Horizontal lollipop chart showing estimated USD stablecoin transfer fees across ${sorted.length} chains`}
          >
            {/* Vertical gridlines & axis labels */}
            {gridTicks.map((tick, idx) => {
              const x = xForFee(tick);
              const label =
                tick === 0
                  ? "$0"
                  : tick >= 1
                    ? `$${tick.toFixed(tick >= 2 ? 0 : 2)}`
                    : tick >= 0.01
                      ? `$${tick.toFixed(2)}`
                      : `$${tick}`;
              return (
                <g key={idx}>
                  <line
                    x1={x}
                    x2={x}
                    y1={padT - 8}
                    y2={svgH - padB + 4}
                    stroke={idx === 0 ? "#c5bfb1" : "#ece8df"}
                    strokeWidth="1"
                  />
                  <text
                    x={x}
                    y={svgH - 12}
                    textAnchor="middle"
                    fontSize="11"
                    fill="#646e7d"
                    className="tabular-nums"
                  >
                    {label}
                  </text>
                </g>
              );
            })}

            {/* Column headers */}
            <text
              x={padL - 12}
              y={14}
              textAnchor="end"
              fontSize="11.5"
              fontWeight="600"
              fill="#485262"
            >
              Rail
            </text>
            <text
              x={svgW - 8}
              y={14}
              textAnchor="end"
              fontSize="11.5"
              fontWeight="600"
              fill="#485262"
            >
              Fee · % of ${transferAmount.toLocaleString("en-US")}
            </text>

            {/* Lollipop rows */}
            {sorted.map((row, idx) => {
              const cy = padT + idx * rowH + rowH / 2;
              const isSelected = activeRow?.chainSlug === row.chainSlug;
              const isOutlier =
                row.estimatedFeeUsd !== null && row.estimatedFeeUsd >= 0.25;
              const color =
                row.status === "stale"
                  ? "#8e98a8"
                  : isOutlier
                    ? "#c2571a"
                    : "#1b4fd8";

              const endX =
                row.estimatedFeeUsd !== null
                  ? xForFee(row.estimatedFeeUsd)
                  : padL;

              return (
                <g
                  key={row.chainSlug}
                  className="cursor-pointer"
                  onMouseEnter={() => setHoveredSlug(row.chainSlug)}
                  onClick={() => setHoveredSlug(row.chainSlug)}
                >
                  <rect
                    x={0}
                    y={cy - rowH / 2}
                    width={svgW}
                    height={rowH}
                    fill={isSelected ? "#f5f2eb" : idx % 2 === 1 ? "#fcfbf9" : "transparent"}
                  />

                  <text
                    x={padL - 12}
                    y={cy + 4}
                    textAnchor="end"
                    fontSize="13"
                    fontWeight={isSelected ? "600" : "500"}
                    fill="#141923"
                  >
                    {row.chainName}
                  </text>

                  {row.estimatedFeeUsd !== null ? (
                    <>
                      <line
                        x1={padL}
                        x2={endX}
                        y1={cy}
                        y2={cy}
                        stroke={color}
                        strokeWidth={isSelected ? "3" : "2"}
                        strokeOpacity="0.85"
                      />
                      <circle
                        cx={endX}
                        cy={cy}
                        r={isSelected ? "6.5" : "5.5"}
                        fill={color}
                        stroke="#ffffff"
                        strokeWidth="1.5"
                      />
                      <text
                        x={svgW - 8}
                        y={cy + 4}
                        textAnchor="end"
                        fontSize="13"
                        className="tabular-nums"
                      >
                        <tspan fontWeight="600" fill="#141923">
                          {formatFeeUsd(row.estimatedFeeUsd)}
                        </tspan>
                        <tspan fill="#646e7d">
                          {"  "}
                          {formatDragPct(row.estimatedFeeUsd, transferAmount)}
                        </tspan>
                      </text>
                    </>
                  ) : (
                    <text
                      x={padL + 10}
                      y={cy + 4}
                      fontSize="12.5"
                      fill="#b42318"
                    >
                      RPC unavailable
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#e6e2d8] bg-[#f8f6f1] px-5 py-3 text-[13px] text-[#485262]">
          <div>
            {activeRow && activeRow.estimatedFeeUsd !== null ? (
              <>
                <strong className="font-semibold text-[#141923]">
                  {activeRow.chainName}
                </strong>{" "}
                observed at{" "}
                <span className="tabular-nums font-medium text-[#141923]">
                  {activeRow.gasPriceRaw !== null
                    ? `${activeRow.gasPriceRaw < 1 ? activeRow.gasPriceRaw.toFixed(4) : activeRow.gasPriceRaw.toLocaleString("en-US", { maximumFractionDigits: 2 })} ${activeRow.gasUnitLabel}`
                    : "n/a"}
                </span>{" "}
                ({activeRow.nativeSymbol} spot:{" "}
                <span className="tabular-nums">
                  {activeRow.nativePriceUsd !== null
                    ? `$${activeRow.nativePriceUsd.toLocaleString("en-US", { maximumFractionDigits: 2 })}`
                    : "n/a"}
                </span>
                , {activeRow.rpcSource} RPC).
              </>
            ) : (
              "Hover any rail to inspect live gas parameters and native token spot price."
            )}
          </div>
          <div className="text-[#646e7d]">
            Tron reflects unstaked energy burn; L2 rows measure execution gas.
          </div>
        </div>
      </div>
    </section>
  );
}
