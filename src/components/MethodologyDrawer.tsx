"use client";

import { useEffect, useState } from "react";
import { TRACKED_CHAINS } from "@/lib/chains";
import { formatUtcTimestamp } from "@/lib/format";
import type { IngestionRun, TransferCostRow } from "@/lib/schemas";

interface MethodologyDrawerProps {
  run: IngestionRun;
  transferCosts: TransferCostRow[];
  forceOpenSignal?: number;
}

const CHAIN_BY_SLUG = new Map(TRACKED_CHAINS.map((c) => [c.slug, c]));

export function MethodologyDrawer({
  run,
  transferCosts,
  forceOpenSignal = 0,
}: MethodologyDrawerProps) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (forceOpenSignal > 0) {
      setOpen(true);
    }
  }, [forceOpenSignal]);

  const maxLatency = Math.max(
    ...transferCosts.map((c) => c.latencyMs ?? 0),
    200
  );

  const statusTone: Record<"ok" | "stale" | "error", string> = {
    ok: "border-[#0d6e64]/30 bg-[#0d6e64]/10 text-[#0d6e64]",
    stale: "border-[#c2571a]/30 bg-[#c2571a]/10 text-[#c2571a]",
    error: "border-[#b42318]/30 bg-[#b42318]/10 text-[#b42318]",
  };

  return (
    <section
      id="methodology"
      className="scroll-mt-20"
      aria-labelledby="methodology-heading"
    >
      <div className="border-t-2 border-[#111722] bg-white shadow-[0_1px_3px_rgba(17,23,34,0.05)]">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          aria-controls="methodology-panel"
          className="flex w-full cursor-pointer items-center justify-between gap-4 px-5 py-4 text-left transition-colors duration-150 hover:bg-[#faf8f4]"
        >
          <div>
            <h2
              id="methodology-heading"
              className="font-editorial text-[22px] font-semibold tracking-[-0.015em] text-[#141923]"
            >
              Methodology and pipeline health
            </h2>
            <p className="mt-0.5 text-[13px] text-[#485262]">
              SQLite snapshot #{run.id} completed{" "}
              <span className="tabular-nums">
                {formatUtcTimestamp(run.completedAt)}
              </span>{" "}
              ({run.chainsOk}/{run.chainsTotal} RPC rails ok,{" "}
              {run.sourceSummary.stablecoinAssetCount} assets parsed in{" "}
              <span className="tabular-nums">
                {run.sourceSummary.durationMs} ms
              </span>
              ).
            </p>
          </div>
          <span className="shrink-0 rounded-[4px] border border-[#d6d0c4] bg-[#f8f6f1] px-3 py-1.5 text-[13px] font-medium text-[#141923]">
            {open ? "Hide details" : "Inspect pipeline"}
          </span>
        </button>

        {open && (
          <div
            id="methodology-panel"
            className="border-t border-[#e6e2d8] px-5 py-5"
          >
            <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
              <div className="lg:col-span-5">
                <h3 className="text-[14px] font-semibold text-[#141923]">
                  Metric definitions and ETL architecture
                </h3>
                <dl className="mt-3 space-y-3.5 text-[14px] text-[#485262]">
                  <div>
                    <dt className="font-medium text-[#141923]">
                      Tracked universe and net flows
                    </dt>
                    <dd className="mt-0.5">
                      Aggregates all USD-pegged assets (
                      <code className="font-mono-meta text-[13px]">
                        pegType = &quot;peggedUSD&quot;
                      </code>
                      ) from the public DeFiLlama Stablecoins API across 10
                      settlement rails. 30-day net flow is current circulating
                      supply minus supply 30 days prior.
                    </dd>
                  </div>
                  <div>
                    <dt className="font-medium text-[#141923]">
                      Issuer buckets and HHI concentration
                    </dt>
                    <dd className="mt-0.5">
                      DAI and USDS are grouped under Sky (DAI/USDS) to reflect the
                      active migration. Herfindahl-Hirschman Index is computed
                      daily as the sum of squared issuer percentage shares (0 to
                      10,000 scale; 2,500+ marks high concentration under DOJ/FTC
                      thresholds).
                    </dd>
                  </div>
                  <div>
                    <dt className="font-medium text-[#141923]">
                      Storage and read-only serving
                    </dt>
                    <dd className="mt-0.5">
                      A daily GitHub Actions cron runs{" "}
                      <code className="font-mono-meta text-[13px]">
                        npm run snapshot
                      </code>
                      , validates upstream JSON with Zod, writes atomically to five
                      SQLite tables (
                      <code className="font-mono-meta text-[13px]">
                        ingestion_runs
                      </code>
                      ,{" "}
                      <code className="font-mono-meta text-[13px]">
                        chain_supply
                      </code>
                      ,{" "}
                      <code className="font-mono-meta text-[13px]">
                        issuer_chain_mix
                      </code>
                      ,{" "}
                      <code className="font-mono-meta text-[13px]">
                        transfer_costs
                      </code>
                      ,{" "}
                      <code className="font-mono-meta text-[13px]">
                        issuer_history
                      </code>
                      ), and deploys read-only on Vercel.
                    </dd>
                  </div>
                  <div>
                    <dt className="font-medium text-[#141923]">
                      Read-only JSON endpoints
                    </dt>
                    <dd className="mt-1 flex flex-wrap gap-4 text-[13px]">
                      <a
                        href="/api/snapshot"
                        className="font-mono-meta text-[#1b4fd8] underline underline-offset-2 hover:text-[#163fb0]"
                      >
                        GET /api/snapshot
                      </a>
                      <a
                        href="/api/health"
                        className="font-mono-meta text-[#1b4fd8] underline underline-offset-2 hover:text-[#163fb0]"
                      >
                        GET /api/health
                      </a>
                    </dd>
                  </div>
                </dl>
              </div>

              <div className="lg:col-span-7">
                <h3 className="text-[14px] font-semibold text-[#141923]">
                  Per-rail RPC probe health and gas assumptions
                </h3>
                <div className="mt-3 overflow-x-auto border border-[#e6e2d8]">
                  <table className="w-full min-w-[520px] border-collapse text-left text-[13px]">
                    <thead>
                      <tr className="border-b border-[#e6e2d8] bg-[#f8f6f1] text-[#485262]">
                        <th className="py-2 pl-3 pr-2 font-medium">Rail</th>
                        <th className="px-2 py-2 font-medium">Status</th>
                        <th className="px-2 py-2 font-medium">Source</th>
                        <th className="px-2 py-2 text-right font-medium">
                          Latency
                        </th>
                        <th className="py-2 pl-3 pr-3 font-medium">
                          Transfer model
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#efece4]">
                      {transferCosts.map((tc) => {
                        const cfg = CHAIN_BY_SLUG.get(tc.chainSlug);
                        const latWidth =
                          tc.latencyMs !== null
                            ? Math.max((tc.latencyMs / maxLatency) * 100, 8)
                            : 0;

                        return (
                          <tr key={tc.chainSlug}>
                            <td className="whitespace-nowrap py-2 pl-3 pr-2 font-medium text-[#141923]">
                              {tc.chainName}
                            </td>
                            <td className="px-2 py-2">
                              <span
                                className={`inline-block rounded-[3px] border px-1.5 py-0.5 font-mono-meta text-[12px] font-medium ${statusTone[tc.status]}`}
                              >
                                {tc.status}
                              </span>
                            </td>
                            <td className="px-2 py-2 font-mono-meta text-[#485262]">
                              {tc.rpcSource}
                            </td>
                            <td className="tabular-nums whitespace-nowrap px-2 py-2 text-right text-[#485262]">
                              <div>
                                {tc.latencyMs !== null
                                  ? `${tc.latencyMs} ms`
                                  : "n/a"}
                              </div>
                              {tc.latencyMs !== null && (
                                <div className="mt-0.5 ml-auto h-[3px] w-12 bg-[#ebe7de]">
                                  <div
                                    className="h-full bg-[#1b4fd8]"
                                    style={{ width: `${latWidth}%` }}
                                  />
                                </div>
                              )}
                            </td>
                            <td className="py-2 pl-3 pr-3 text-[#485262]">
                              {tc.errorMessage
                                ? tc.errorMessage
                                : (cfg?.transferAssumptions ?? "")}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
