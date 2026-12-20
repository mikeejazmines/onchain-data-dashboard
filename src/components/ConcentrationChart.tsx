"use client";

import { useMemo, useState } from "react";
import { formatPct, formatUsdCompact } from "@/lib/format";
import type { IssuerHistoryPoint } from "@/lib/schemas";
import { classifyHhi } from "@/lib/transforms";
import { ISSUER_COLORS } from "./IssuerMatrixChart";
import { SegmentedControl } from "./SegmentedControl";

type AreaMode = "share" | "supply";

const AREA_OPTIONS = [
  { value: "share", label: "Market share (%)" },
  { value: "supply", label: "Supply ($B)" },
] as const;

const SERIES_KEYS = [
  { key: "usdtUsd", label: "USDT", color: ISSUER_COLORS.USDT },
  { key: "usdcUsd", label: "USDC", color: ISSUER_COLORS.USDC },
  { key: "usdsUsd", label: "DAI/USDS", color: ISSUER_COLORS["DAI/USDS"] },
  { key: "usdeUsd", label: "USDe", color: ISSUER_COLORS.USDe },
  { key: "otherUsd", label: "Other", color: ISSUER_COLORS.Other },
] as const;

interface ConcentrationChartProps {
  history: IssuerHistoryPoint[];
}

export function ConcentrationChart({ history }: ConcentrationChartProps) {
  const [mode, setMode] = useState<AreaMode>("share");
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const count = history.length;
  const activeIndex = hoverIdx !== null ? hoverIdx : Math.max(0, count - 1);
  const activePoint = history[activeIndex];

  const width = 920;
  const padLeft = 56;
  const padRight = 68;
  const plotWidth = width - padLeft - padRight;

  const topHeight = 230;
  const topPadY = 16;
  const topPlotHeight = topHeight - topPadY * 2;

  const hhiHeight = 150;
  const hhiPadTop = 18;
  const hhiPadBottom = 26;
  const hhiPlotHeight = hhiHeight - hhiPadTop - hhiPadBottom;

  const maxTotalSupply = useMemo(() => {
    const rawMax = Math.max(...history.map((p) => p.totalSupplyUsd), 1);
    return Math.ceil(rawMax / 50e9) * 50e9;
  }, [history]);

  const hhiDomain = useMemo(() => {
    const values = history.map((p) => p.hhi);
    const minVal = Math.min(...values, 2200);
    const maxVal = Math.max(...values, 5000);
    const lo = Math.max(0, Math.floor((minVal - 200) / 500) * 500);
    const hi = Math.min(10_000, Math.ceil((maxVal + 250) / 500) * 500);
    return { min: lo, max: Math.max(hi, lo + 1000) };
  }, [history]);

  const xFor = (i: number) =>
    count <= 1 ? padLeft : padLeft + (i / (count - 1)) * plotWidth;

  const { stackedPaths, rightLabels } = useMemo(() => {
    if (count === 0) return { stackedPaths: [], rightLabels: [] };
    const cumulative: number[][] = Array.from({ length: count }, () => [0]);

    for (let i = 0; i < count; i++) {
      const pt = history[i];
      let acc = 0;
      for (const s of SERIES_KEYS) {
        const val = pt[s.key];
        const normalized =
          mode === "share"
            ? pt.totalSupplyUsd > 0
              ? (val / pt.totalSupplyUsd) * 100
              : 0
            : val;
        acc += normalized;
        cumulative[i].push(acc);
      }
    }

    const yMax = mode === "share" ? 100 : maxTotalSupply;
    const yFor = (v: number) =>
      topPadY + topPlotHeight - (Math.min(v, yMax) / yMax) * topPlotHeight;

    const lastIdx = count - 1;
    const paths = SERIES_KEYS.map((series, sIdx) => {
      const upperPoints = history.map(
        (_, i) => `${xFor(i).toFixed(1)},${yFor(cumulative[i][sIdx + 1]).toFixed(1)}`
      );
      const lowerPoints = history
        .map((_, i) => `${xFor(i).toFixed(1)},${yFor(cumulative[i][sIdx]).toFixed(1)}`)
        .reverse();
      return {
        ...series,
        d: `M ${upperPoints.join(" L ")} L ${lowerPoints.join(" L ")} Z`,
      };
    });

    const labels = SERIES_KEYS.map((series, sIdx) => {
      const loY = yFor(cumulative[lastIdx][sIdx]);
      const hiY = yFor(cumulative[lastIdx][sIdx + 1]);
      const bandHeight = Math.abs(loY - hiY);
      return {
        key: series.key,
        label: series.label,
        color: series.color,
        y: (loY + hiY) / 2 + 4,
        show: bandHeight >= 14,
      };
    });

    return { stackedPaths: paths, rightLabels: labels };
  }, [history, count, mode, maxTotalSupply, plotWidth, topPlotHeight]);

  const hhiYFor = (v: number) =>
    hhiPadTop +
    hhiPlotHeight -
    ((v - hhiDomain.min) / (hhiDomain.max - hhiDomain.min)) * hhiPlotHeight;

  const hhiLinePath = useMemo(() => {
    if (count === 0) return "";
    return history
      .map(
        (pt, i) =>
          `${i === 0 ? "M" : "L"} ${xFor(i).toFixed(1)},${hhiYFor(pt.hhi).toFixed(1)}`
      )
      .join(" ");
  }, [history, count, hhiDomain, plotWidth, hhiPlotHeight]);

  const xTickIndices = useMemo(() => {
    if (count <= 1) return [0];
    const last = count - 1;
    const raw = [
      0,
      Math.round(last * 0.25),
      Math.round(last * 0.5),
      Math.round(last * 0.75),
      last,
    ];
    return [...new Set(raw)];
  }, [count]);

  function handlePointerMove(e: React.MouseEvent<SVGSVGElement>) {
    if (count <= 1) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const svgX = ((e.clientX - rect.left) / rect.width) * width;
    const clamped = Math.max(padLeft, Math.min(width - padRight, svgX));
    const ratio = (clamped - padLeft) / plotWidth;
    setHoverIdx(Math.round(ratio * (count - 1)));
  }

  if (count === 0 || !activePoint) {
    return null;
  }

  const activeX = xFor(activeIndex);
  const thresholdY = hhiYFor(2500);
  const showThreshold = 2500 >= hhiDomain.min && 2500 <= hhiDomain.max;

  return (
    <section
      id="concentration"
      className="scroll-mt-20"
      aria-labelledby="concentration-heading"
    >
      <div className="border-t-2 border-[#111722] bg-white shadow-[0_1px_3px_rgba(17,23,34,0.05)]">
        <div className="flex flex-col gap-4 border-b border-[#e6e2d8] px-5 py-5 md:flex-row md:items-end md:justify-between">
          <div className="max-w-[60ch]">
            <h2
              id="concentration-heading"
              className="font-editorial text-[24px] leading-tight font-semibold tracking-[-0.015em] text-[#141923]"
            >
              Issuer market share and concentration (90 days)
            </h2>
            <p className="mt-1.5 text-[14px] text-[#485262]">
              Global USD stablecoin composition paired with the daily
              Herfindahl-Hirschman Index (HHI). Scrub across either panel to
              inspect historical daily concentration.
            </p>
          </div>

          <SegmentedControl
            ariaLabel="Historical stacked area mode"
            options={AREA_OPTIONS}
            value={mode}
            onChange={setMode}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-b border-[#e6e2d8] bg-[#f8f6f1] px-5 py-3 text-[13px]">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span className="tabular-nums font-semibold text-[#141923]">
              {activePoint.date}
            </span>
            <span className="tabular-nums text-[#485262]">
              Total:{" "}
              <strong className="font-semibold text-[#141923]">
                {formatUsdCompact(activePoint.totalSupplyUsd)}
              </strong>
            </span>
            <span className="tabular-nums text-[#485262]">
              HHI:{" "}
              <strong className="font-semibold text-[#141923]">
                {Math.round(activePoint.hhi).toLocaleString("en-US")}
              </strong>{" "}
              ({classifyHhi(activePoint.hhi)})
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            {SERIES_KEYS.map((s) => {
              const val = activePoint[s.key];
              const pct =
                activePoint.totalSupplyUsd > 0
                  ? (val / activePoint.totalSupplyUsd) * 100
                  : 0;
              return (
                <span
                  key={s.key}
                  className="inline-flex items-center gap-1.5 text-[#485262]"
                >
                  <span
                    className="inline-block h-2.5 w-2.5"
                    style={{ backgroundColor: s.color }}
                    aria-hidden="true"
                  />
                  <span>{s.label}</span>
                  <span className="tabular-nums font-medium text-[#141923]">
                    {mode === "share"
                      ? formatPct(pct, 1)
                      : formatUsdCompact(val)}
                  </span>
                </span>
              );
            })}
          </div>
        </div>

        <div className="px-2 pt-3 pb-1 sm:px-4">
          <svg
            viewBox={`0 0 ${width} ${topHeight}`}
            className="block w-full select-none"
            role="img"
            aria-label="90-day USD stablecoin issuer share stacked area chart"
            onMouseMove={handlePointerMove}
            onMouseLeave={() => setHoverIdx(null)}
          >
            {[0, 0.25, 0.5, 0.75, 1].map((t) => {
              const y = topPadY + topPlotHeight - t * topPlotHeight;
              const label =
                mode === "share"
                  ? `${Math.round(t * 100)}%`
                  : formatUsdCompact(t * maxTotalSupply);
              return (
                <g key={t}>
                  <line
                    x1={padLeft}
                    x2={width - padRight}
                    y1={y}
                    y2={y}
                    stroke="#ece8df"
                    strokeWidth="1"
                  />
                  <text
                    x={padLeft - 8}
                    y={y + 4}
                    textAnchor="end"
                    fontSize="11"
                    fill="#646e7d"
                    className="tabular-nums"
                  >
                    {label}
                  </text>
                </g>
              );
            })}

            {stackedPaths.map((s) => (
              <path
                key={s.key}
                d={s.d}
                fill={s.color}
                fillOpacity="0.9"
                stroke="#ffffff"
                strokeWidth="0.7"
              />
            ))}

            {/* Right-edge direct labels */}
            {rightLabels
              .filter((l) => l.show)
              .map((l) => (
                <text
                  key={l.key}
                  x={width - padRight + 8}
                  y={l.y}
                  fontSize="11.5"
                  fontWeight="600"
                  fill={l.color}
                >
                  {l.label}
                </text>
              ))}

            <line
              x1={activeX}
              x2={activeX}
              y1={topPadY}
              y2={topPadY + topPlotHeight}
              stroke="#111722"
              strokeWidth="1.25"
              strokeDasharray="3 3"
            />
          </svg>
        </div>

        <div className="border-t border-[#ece8df] px-2 pt-3 pb-4 sm:px-4">
          <div className="mb-1 flex flex-wrap items-center justify-between gap-2 px-1 text-[13px] text-[#485262]">
            <span className="font-semibold text-[#141923]">
              Herfindahl-Hirschman Index (0 to 10,000)
            </span>
            <span className="text-[#646e7d]">
              Shaded zone: 2,500+ highly concentrated (DOJ/FTC standard)
            </span>
          </div>

          <svg
            viewBox={`0 0 ${width} ${hhiHeight}`}
            className="block w-full select-none"
            role="img"
            aria-label="90-day Herfindahl-Hirschman Index trend line"
            onMouseMove={handlePointerMove}
            onMouseLeave={() => setHoverIdx(null)}
          >
            {showThreshold && (
              <rect
                x={padLeft}
                y={hhiPadTop}
                width={plotWidth}
                height={Math.max(0, thresholdY - hhiPadTop)}
                fill="#c2571a"
                fillOpacity="0.06"
              />
            )}

            {[0, 0.5, 1].map((t) => {
              const v = hhiDomain.min + t * (hhiDomain.max - hhiDomain.min);
              const y = hhiYFor(v);
              return (
                <g key={t}>
                  <line
                    x1={padLeft}
                    x2={width - padRight}
                    y1={y}
                    y2={y}
                    stroke="#ece8df"
                    strokeWidth="1"
                  />
                  <text
                    x={padLeft - 8}
                    y={y + 4}
                    textAnchor="end"
                    fontSize="11"
                    fill="#646e7d"
                    className="tabular-nums"
                  >
                    {Math.round(v).toLocaleString("en-US")}
                  </text>
                </g>
              );
            })}

            {showThreshold && (
              <g>
                <line
                  x1={padLeft}
                  x2={width - padRight}
                  y1={thresholdY}
                  y2={thresholdY}
                  stroke="#c2571a"
                  strokeWidth="1.2"
                  strokeDasharray="4 4"
                />
                <text
                  x={width - padRight + 8}
                  y={thresholdY + 4}
                  fontSize="11"
                  fontWeight="600"
                  fill="#c2571a"
                >
                  2,500
                </text>
              </g>
            )}

            <path
              d={hhiLinePath}
              fill="none"
              stroke="#111722"
              strokeWidth="2.25"
              strokeLinejoin="round"
            />

            <line
              x1={activeX}
              x2={activeX}
              y1={hhiPadTop}
              y2={hhiPadTop + hhiPlotHeight}
              stroke="#111722"
              strokeWidth="1.25"
              strokeDasharray="3 3"
            />
            <circle
              cx={activeX}
              cy={hhiYFor(activePoint.hhi)}
              r="4.5"
              fill="#1b4fd8"
              stroke="#ffffff"
              strokeWidth="1.75"
            />

            {xTickIndices.map((idx) => (
              <text
                key={idx}
                x={xFor(idx)}
                y={hhiHeight - 6}
                textAnchor={
                  idx === 0
                    ? "start"
                    : idx === count - 1
                      ? "end"
                      : "middle"
                }
                fontSize="11"
                fill="#646e7d"
                className="tabular-nums"
              >
                {history[idx].date.slice(5)}
              </text>
            ))}
          </svg>
        </div>
      </div>
    </section>
  );
}
