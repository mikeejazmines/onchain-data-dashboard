"use client";

import { useState } from "react";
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

  const validFees = snapshot.transferCosts
    .map((c) => c.estimatedFeeUsd)
    .filter((v): v is number => v !== null && v > 0);
  const medianFeeUsd = computeMedian(validFees);
  const medianBps = medianFeeUsd !== null ? (medianFeeUsd / 100) * 10_000 : null;

  const isPositiveFlow = snapshot.run.totalNetFlow30dUsd >= 0;

  return (
    <div className="min-h-screen bg-[#f6f7f9] text-[#11161d]">
      <header className="sticky top-0 z-20 border-b border-[#dce1e8] bg-white/95 backdrop-blur-xs">
        <div className="mx-auto flex h-14 max-w-[1160px] items-center justify-between gap-4 px-4 sm:px-6">
          <a
            href="#top"
            className="text-[16px] font-bold tracking-[-0.02em] text-[#11161d]"
          >
            Stablecoin Rails
          </a>

          <nav
            aria-label="Primary sections"
            className="hidden items-center gap-6 text-[13px] font-medium text-[#4a5565] md:flex"
          >
            <a
              href="#flows"
              className="transition-colors duration-150 hover:text-[#11161d]"
            >
              Stock &amp; flows
            </a>
            <a
              href="#mix"
              className="transition-colors duration-150 hover:text-[#11161d]"
            >
              Issuer mix
            </a>
            <a
              href="#costs"
              className="transition-colors duration-150 hover:text-[#11161d]"
            >
              Transfer cost
            </a>
            <a
              href="#concentration"
              className="transition-colors duration-150 hover:text-[#11161d]"
            >
              Concentration
            </a>
            <a
              href="#methodology"
              onClick={() => setMethodologySignal((n) => n + 1)}
              className="transition-colors duration-150 hover:text-[#11161d]"
            >
              Methodology
            </a>
          </nav>

          <div className="flex items-center gap-4 text-[13px]">
            <a
              href="/api/snapshot"
              className="font-medium text-[#4a5565] transition-colors duration-150 hover:text-[#11161d]"
            >
              JSON API
            </a>
            <a
              href="https://github.com/mikeejazmines/onchain-data-dashboard"
              target="_blank"
              rel="noreferrer"
              className="font-medium text-[#1d4ed8] transition-colors duration-150 hover:text-[#1e40af]"
            >
              GitHub
            </a>
          </div>
        </div>
      </header>

      <main
        id="top"
        className="mx-auto max-w-[1160px] px-4 pt-8 pb-16 sm:px-6"
      >
        <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
          <div className="max-w-[65ch]">
            <h1 className="text-[28px] leading-[1.15] font-bold tracking-[-0.025em] text-[#11161d] sm:text-[32px]">
              Multi-chain USD stablecoin rails
            </h1>
            <p className="mt-2 text-[14px] text-[#4a5565]">
              Read-only public ledger analytics across 10 settlement networks,
              comparing circulating supply, 30-day net flows, issuer specialization,
              live transfer costs, and concentration from a daily SQLite snapshot.
            </p>
          </div>
          <div className="tabular-nums shrink-0 text-[13px] text-[#647082] md:text-right">
            <div>Snapshot {formatUtcTimestamp(snapshot.run.completedAt)}</div>
            <div>
              Pipeline run #{snapshot.run.id} ({snapshot.run.chainsOk} of{" "}
              {snapshot.run.chainsTotal} RPC rails healthy)
            </div>
          </div>
        </div>

        <section
          aria-label="Headline indicators"
          className="mt-6 grid grid-cols-1 gap-px border border-[#dce1e8] bg-[#dce1e8] sm:grid-cols-2 lg:grid-cols-4"
        >
          <div className="bg-white p-4">
            <div className="text-[13px] font-medium text-[#4a5565]">
              Tracked USD supply
            </div>
            <div className="tabular-nums mt-1.5 text-[28px] leading-none font-semibold tracking-[-0.02em] text-[#11161d]">
              {formatUsdCompact(snapshot.run.totalSupplyUsd)}
            </div>
            <div className="mt-2 text-[13px] text-[#647082]">
              Across {snapshot.chains.length} tracked settlement rails
            </div>
          </div>

          <div className="bg-white p-4">
            <div className="text-[13px] font-medium text-[#4a5565]">
              30-day net flow
            </div>
            <div
              className={`tabular-nums mt-1.5 text-[28px] leading-none font-semibold tracking-[-0.02em] ${
                isPositiveFlow ? "text-[#0f766e]" : "text-[#b91c1c]"
              }`}
            >
              {formatSignedUsdCompact(snapshot.run.totalNetFlow30dUsd)}
            </div>
            <div className="mt-2 text-[13px] text-[#647082]">
              Net change in circulating USD supply
            </div>
          </div>

          <div className="bg-white p-4">
            <div className="text-[13px] font-medium text-[#4a5565]">
              Median transfer fee
            </div>
            <div className="tabular-nums mt-1.5 text-[28px] leading-none font-semibold tracking-[-0.02em] text-[#11161d]">
              {medianFeeUsd !== null ? formatFeeUsd(medianFeeUsd) : "n/a"}
            </div>
            <div className="tabular-nums mt-2 text-[13px] text-[#647082]">
              {medianBps !== null
                ? `${formatBps(medianBps)} on a $100 transfer`
                : "RPC telemetry unavailable"}
            </div>
          </div>

          <div className="bg-white p-4">
            <div className="text-[13px] font-medium text-[#4a5565]">
              Issuer concentration (HHI)
            </div>
            <div className="tabular-nums mt-1.5 text-[28px] leading-none font-semibold tracking-[-0.02em] text-[#11161d]">
              {Math.round(snapshot.run.hhi).toLocaleString("en-US")}
            </div>
            <div className="mt-2 text-[13px] text-[#647082]">
              {classifyHhi(snapshot.run.hhi)} (2,500+ threshold)
            </div>
          </div>
        </section>

        <section
          aria-label="Automated snapshot takeaways"
          className="mt-4 grid grid-cols-1 divide-y divide-[#dce1e8] border border-[#dce1e8] bg-white md:grid-cols-3 md:divide-x md:divide-y-0"
        >
          {snapshot.takeaways.map((item) => (
            <article key={item.id} className="p-4">
              <p className="text-[14px] leading-snug font-semibold text-[#11161d]">
                {item.headline}
              </p>
              <p className="mt-1.5 text-[13px] text-[#4a5565]">{item.detail}</p>
            </article>
          ))}
        </section>

        <div className="mt-10 space-y-10">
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

      <footer className="border-t border-[#dce1e8] bg-white">
        <div className="mx-auto flex max-w-[1160px] flex-col gap-2 px-4 py-5 text-[13px] text-[#647082] sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div>
            Data sources: DeFiLlama Stablecoins API and public network RPCs.
            Read-only educational and systems-engineering analytics.
          </div>
          <div className="flex items-center gap-4">
            <a
              href="/api/health"
              className="transition-colors duration-150 hover:text-[#11161d]"
            >
              Pipeline health
            </a>
            <a
              href="https://github.com/mikeejazmines/onchain-data-dashboard"
              target="_blank"
              rel="noreferrer"
              className="transition-colors duration-150 hover:text-[#11161d]"
            >
              Source (MIT)
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
