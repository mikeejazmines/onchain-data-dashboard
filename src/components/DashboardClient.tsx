"use client";

import { useMemo, useState } from "react";
import {
  formatBps,
  formatFeeUsd,
  formatSignedUsdCompact,
  formatUsdCompact,
  formatUtcTimestamp,
} from "@/lib/format";
import type { DashboardSnapshot } from "@/lib/schemas";
import { classifyHhi, computeMedian } from "@/lib/transforms";
import { ConcentrationChart } from "./ConcentrationChart";
import { IssuerMatrixChart } from "./IssuerMatrixChart";
import { MethodologyDrawer } from "./MethodologyDrawer";
import { StockFlowChart } from "./StockFlowChart";
import { TransferCostChart } from "./TransferCostChart";

interface DashboardClientProps {
  snapshot: DashboardSnapshot;
}

export function DashboardClient({ snapshot }: DashboardClientProps) {
  const [methodologySignal, setMethodologySignal] = useState(0);

  const validFees = useMemo(
    () =>
      snapshot.transferCosts
        .map((c) => c.estimatedFeeUsd)
        .filter((v): v is number => v !== null && v > 0)
        .sort((a, b) => a - b),
    [snapshot.transferCosts]
  );

  const medianFeeUsd = computeMedian(validFees);
  const medianBps = medianFeeUsd !== null ? (medianFeeUsd / 100) * 10_000 : null;
  const minFeeUsd = validFees[0] ?? null;
  const maxFeeUsd = validFees[validFees.length - 1] ?? null;

  const isPositiveFlow = snapshot.run.totalNetFlow30dUsd >= 0;

  // 90-day supply sparkline path for KPI 1
  const sparkPath = useMemo(() => {
    const pts = snapshot.issuerHistory;
    if (pts.length < 2) return "";
    const vals = pts.map((p) => p.totalSupplyUsd);
    const min = Math.min(...vals);
    const max = Math.max(...vals);
    const span = Math.max(max - min, 1);
    const w = 132;
    const h = 26;
    return pts
      .map((p, i) => {
        const x = (i / (pts.length - 1)) * w;
        const y = h - 2 - ((p.totalSupplyUsd - min) / span) * (h - 4);
        return `${i === 0 ? "M" : "L"} ${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(" ");
  }, [snapshot.issuerHistory]);

  // Inflow vs outflow ratio across rails for KPI 2
  const { totalInflow, totalOutflow } = useMemo(() => {
    let inf = 0;
    let out = 0;
    for (const c of snapshot.chains) {
      if (c.netFlow30dUsd >= 0) inf += c.netFlow30dUsd;
      else out += Math.abs(c.netFlow30dUsd);
    }
    return { totalInflow: inf, totalOutflow: out };
  }, [snapshot.chains]);

  const grossFlow = totalInflow + totalOutflow;
  const inflowSharePct = grossFlow > 0 ? (totalInflow / grossFlow) * 100 : 50;

  // Compact callout metric for each of the 3 automated takeaways
  const takeawayCallouts = useMemo(() => {
    const topFlow = [...snapshot.chains].sort(
      (a, b) => b.netFlow30dUsd - a.netFlow30dUsd
    )[0];
    const usdtTop = [...snapshot.chains]
      .filter((c) => c.dominantIssuer === "USDT" && c.supplyUsd > 5e8)
      .sort((a, b) => b.dominantIssuerSharePct - a.dominantIssuerSharePct)[0];
    const usdcTop = [...snapshot.chains]
      .filter((c) => c.dominantIssuer === "USDC" && c.supplyUsd > 5e8)
      .sort((a, b) => b.dominantIssuerSharePct - a.dominantIssuerSharePct)[0];
    const ratio =
      minFeeUsd && maxFeeUsd ? Math.round(maxFeeUsd / minFeeUsd) : null;

    return [
      topFlow ? formatSignedUsdCompact(topFlow.netFlow30dUsd) : "30d flow",
      usdtTop && usdcTop
        ? `${Math.round(usdtTop.dominantIssuerSharePct)}% vs ${Math.round(usdcTop.dominantIssuerSharePct)}%`
        : "Rail split",
      ratio ? `${ratio.toLocaleString("en-US")}x` : "Fee spread",
    ];
  }, [snapshot.chains, minFeeUsd, maxFeeUsd]);

  return (
    <div className="min-h-screen bg-[#f4f2ec] text-[#141923]">
      {/* Sticky single-line dark-ink masthead */}
      <header className="sticky top-0 z-20 border-b border-[#263247] bg-[#111722]/98 backdrop-blur-xs">
        <div className="mx-auto flex h-14 max-w-[1180px] items-center justify-between gap-4 px-4 sm:px-6">
          <a
            href="#top"
            className="font-editorial text-[19px] font-semibold tracking-[-0.015em] text-white"
          >
            Stablecoin Rails
          </a>

          <nav
            aria-label="Primary sections"
            className="hidden items-center gap-6 text-[13px] font-medium text-[#b5c0d0] md:flex"
          >
            <a
              href="#flows"
              className="transition-colors duration-150 hover:text-white"
            >
              Stock &amp; momentum
            </a>
            <a
              href="#mix"
              className="transition-colors duration-150 hover:text-white"
            >
              Issuer mix
            </a>
            <a
              href="#costs"
              className="transition-colors duration-150 hover:text-white"
            >
              Transfer cost
            </a>
            <a
              href="#concentration"
              className="transition-colors duration-150 hover:text-white"
            >
              Concentration
            </a>
            <a
              href="#methodology"
              onClick={() => setMethodologySignal((n) => n + 1)}
              className="transition-colors duration-150 hover:text-white"
            >
              Methodology
            </a>
          </nav>

          <div className="flex items-center gap-4 text-[13px]">
            <a
              href="/api/snapshot"
              className="font-medium text-[#b5c0d0] transition-colors duration-150 hover:text-white"
            >
              JSON API
            </a>
            <a
              href="https://github.com/mikeejazmines/onchain-data-dashboard"
              target="_blank"
              rel="noreferrer"
              className="rounded-[4px] border border-[#32415c] bg-[#1b2639] px-2.5 py-1 font-medium text-white transition-colors duration-150 hover:bg-[#24324b]"
            >
              GitHub
            </a>
          </div>
        </div>
      </header>

      {/* Editorial dark-ink opening band with immediate live KPIs */}
      <div id="top" className="border-b border-[#263247] bg-[#111722] text-white">
        <div className="mx-auto max-w-[1180px] px-4 pt-8 pb-9 sm:px-6">
          <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
            <div className="max-w-[740px]">
              <h1 className="font-editorial text-[32px] leading-[1.12] font-semibold tracking-[-0.02em] text-white sm:text-[36px]">
                Multi-chain USD stablecoin rails
              </h1>
              <p className="mt-2.5 max-w-[64ch] text-[14px] text-[#b5c0d0]">
                Public ledger analytics across 10 settlement networks comparing
                circulating supply, 30-day net flows, issuer specialization,
                RPC-observed transfer economics, and concentration from a daily
                SQLite snapshot.
              </p>
            </div>
            <div className="tabular-nums shrink-0 text-[13px] text-[#98a6bb] md:text-right">
              <div>Snapshot {formatUtcTimestamp(snapshot.run.completedAt)}</div>
              <div>
                Run #{snapshot.run.id} · {snapshot.run.chainsOk} of{" "}
                {snapshot.run.chainsTotal} RPC rails healthy
              </div>
            </div>
          </div>

          <section
            aria-label="Headline indicators"
            className="mt-7 grid grid-cols-1 gap-px border border-[#263247] bg-[#263247] sm:grid-cols-2 lg:grid-cols-4"
          >
            {/* KPI 1: Tracked USD supply + 90d sparkline */}
            <div className="flex flex-col justify-between bg-[#172030] p-4">
              <div>
                <div className="text-[13px] font-medium text-[#b5c0d0]">
                  Tracked USD supply
                </div>
                <div className="tabular-nums mt-1.5 text-[30px] leading-none font-semibold tracking-[-0.02em] text-white">
                  {formatUsdCompact(snapshot.run.totalSupplyUsd)}
                </div>
              </div>
              <div className="mt-3 flex items-end justify-between gap-2">
                <span className="text-[13px] text-[#98a6bb]">
                  {snapshot.chains.length} tracked rails
                </span>
                {sparkPath && (
                  <svg
                    viewBox="0 0 132 26"
                    className="h-[24px] w-[108px] shrink-0"
                    aria-hidden="true"
                  >
                    <path
                      d={sparkPath}
                      fill="none"
                      stroke="#5eead4"
                      strokeWidth="1.75"
                      strokeLinejoin="round"
                    />
                  </svg>
                )}
              </div>
            </div>

            {/* KPI 2: 30-day net flow + inflow/outflow balance bar */}
            <div className="flex flex-col justify-between bg-[#172030] p-4">
              <div>
                <div className="text-[13px] font-medium text-[#b5c0d0]">
                  30-day net flow
                </div>
                <div
                  className={`tabular-nums mt-1.5 text-[30px] leading-none font-semibold tracking-[-0.02em] ${
                    isPositiveFlow ? "text-[#5eead4]" : "text-[#fca5a5]"
                  }`}
                >
                  {formatSignedUsdCompact(snapshot.run.totalNetFlow30dUsd)}
                </div>
              </div>
              <div className="mt-3">
                <div className="flex h-[5px] w-full overflow-hidden bg-[#263247]">
                  <div
                    className="h-full bg-[#2dd4bf]"
                    style={{ width: `${inflowSharePct}%` }}
                  />
                  <div
                    className="h-full bg-[#f87171]"
                    style={{ width: `${100 - inflowSharePct}%` }}
                  />
                </div>
                <div className="tabular-nums mt-1.5 flex justify-between text-[13px] text-[#98a6bb]">
                  <span>In {formatUsdCompact(totalInflow)}</span>
                  <span>Out {formatUsdCompact(totalOutflow)}</span>
                </div>
              </div>
            </div>

            {/* KPI 3: Median transfer fee + observed range */}
            <div className="flex flex-col justify-between bg-[#172030] p-4">
              <div>
                <div className="text-[13px] font-medium text-[#b5c0d0]">
                  Median transfer fee
                </div>
                <div className="tabular-nums mt-1.5 text-[30px] leading-none font-semibold tracking-[-0.02em] text-white">
                  {medianFeeUsd !== null ? formatFeeUsd(medianFeeUsd) : "n/a"}
                </div>
              </div>
              <div className="mt-3">
                <div className="tabular-nums text-[13px] text-[#98a6bb]">
                  {medianBps !== null
                    ? `${formatBps(medianBps)} on $100`
                    : "RPC telemetry unavailable"}
                </div>
                {minFeeUsd !== null && maxFeeUsd !== null && (
                  <div className="tabular-nums mt-0.5 text-[13px] text-[#b5c0d0]">
                    Range: {formatFeeUsd(minFeeUsd)} to {formatFeeUsd(maxFeeUsd)}
                  </div>
                )}
              </div>
            </div>

            {/* KPI 4: Issuer concentration HHI + 0-10000 gauge */}
            <div className="flex flex-col justify-between bg-[#172030] p-4">
              <div>
                <div className="text-[13px] font-medium text-[#b5c0d0]">
                  Issuer concentration (HHI)
                </div>
                <div className="tabular-nums mt-1.5 text-[30px] leading-none font-semibold tracking-[-0.02em] text-white">
                  {Math.round(snapshot.run.hhi).toLocaleString("en-US")}
                </div>
              </div>
              <div className="mt-3">
                <div className="relative h-[5px] w-full bg-[#263247]">
                  <div
                    className="h-full bg-[#f59e0b]"
                    style={{
                      width: `${Math.min((snapshot.run.hhi / 10_000) * 100, 100)}%`,
                    }}
                  />
                  <div
                    className="absolute top-[-2px] bottom-[-2px] left-[25%] w-[1px] bg-white/80"
                    title="2,500 DOJ/FTC threshold"
                    aria-hidden="true"
                  />
                </div>
                <div className="mt-1.5 text-[13px] text-[#98a6bb]">
                  {classifyHhi(snapshot.run.hhi)} (2,500+ line)
                </div>
              </div>
            </div>
          </section>
        </div>
      </div>

      {/* Main editorial paper workspace */}
      <main className="mx-auto max-w-[1180px] px-4 pt-7 pb-16 sm:px-6">
        {/* 3 Editorial Key Findings with crisp numeric callouts */}
        <section
          aria-label="Automated snapshot takeaways"
          className="grid grid-cols-1 gap-px border border-[#ddd8cc] bg-[#ddd8cc] shadow-[0_1px_2px_rgba(17,23,34,0.04)] md:grid-cols-3"
        >
          {snapshot.takeaways.map((item, idx) => (
            <article key={item.id} className="bg-white p-5">
              <div className="tabular-nums text-[22px] leading-none font-bold tracking-[-0.02em] text-[#1b4fd8]">
                {takeawayCallouts[idx]}
              </div>
              <p className="mt-2 text-[14px] leading-snug font-semibold text-[#141923]">
                {item.headline}
              </p>
              <p className="mt-1.5 text-[13px] text-[#485262]">{item.detail}</p>
            </article>
          ))}
        </section>

        <div className="mt-9 space-y-9">
          <StockFlowChart chains={snapshot.chains} />
          <IssuerMatrixChart
            chains={snapshot.chains}
            issuerMix={snapshot.issuerMix}
          />
          <TransferCostChart transferCosts={snapshot.transferCosts} />
          <ConcentrationChart history={snapshot.issuerHistory} />
          <MethodologyDrawer
            run={snapshot.run}
            transferCosts={snapshot.transferCosts}
            forceOpenSignal={methodologySignal}
          />
        </div>
      </main>

      <footer className="border-t border-[#ddd8cc] bg-white">
        <div className="mx-auto flex max-w-[1180px] flex-col gap-2 px-4 py-5 text-[13px] text-[#646e7d] sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div>
            Data sources: DeFiLlama Stablecoins API and public network RPCs.
            Read-only systems and ledger analytics.
          </div>
          <div className="flex items-center gap-4">
            <a
              href="/api/health"
              className="transition-colors duration-150 hover:text-[#141923]"
            >
              Pipeline health
            </a>
            <a
              href="https://github.com/mikeejazmines/onchain-data-dashboard"
              target="_blank"
              rel="noreferrer"
              className="transition-colors duration-150 hover:text-[#141923]"
            >
              Source (MIT)
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
