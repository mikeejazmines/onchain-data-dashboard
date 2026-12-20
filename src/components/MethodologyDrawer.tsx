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

  const statusTone: Record<"ok" | "stale" | "error", string> = {
    ok: "border-[#0f766e]/30 bg-[#0f766e]/10 text-[#0f766e]",
    stale: "border-[#b45309]/30 bg-[#b45309]/10 text-[#b45309]",
    error: "border-[#b91c1c]/30 bg-[#b91c1c]/10 text-[#b91c1c]",
  };

  return (
    <section
      id="methodology"
      className="scroll-mt-20 border-t border-[#dce1e8] pt-8"
      aria-labelledby="methodology-heading"
    >
      <div className="border border-[#dce1e8] bg-white">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          aria-controls="methodology-panel"
          className="flex w-full cursor-pointer items-center justify-between gap-4 px-4 py-4 text-left transition-colors duration-150 hover:bg-[#f8f9fb]"
        >
          <div>
            <h2
              id="methodology-heading"
              className="text-[20px] font-semibold tracking-[-0.015em] text-[#11161d]"
            >
              Methodology and pipeline health
            </h2>
            <p className="mt-0.5 text-[13px] text-[#4a5565]">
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
          <span className="shrink-0 text-[13px] font-medium text-[#1d4ed8]">
            {open ? "Hide details" : "Inspect pipeline"}
          </span>
        </button>

        {open && (
          <div
            id="methodology-panel"
            className="border-t border-[#dce1e8] px-4 py-5"
          >
            <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
              <div>
                <h3 className="text-[14px] font-semibold text-[#11161d]">
                  Metric definitions and ETL architecture
                </h3>
                <dl className="mt-3 space-y-3 text-[14px] text-[#4a5565]">
                  <div>
                    <dt className="font-medium text-[#11161d]">
                      Tracked universe and net flows
                    </dt>
                    <dd className="mt-0.5">
                      Aggregates all USD-pegged assets (
                      <code className="font-mono-meta text-[13px]">
                        pegType = &quot;peggedUSD&quot;
                      </code>
                      ) from the public DeFiLlama Stablecoins API across 10 major
                      settlement rails. 30-day net flow is current circulating
                      supply minus supply 30 days prior.
                    </dd>
                  </div>
                  <div>
                    <dt className="font-medium text-[#11161d]">
                      Issuer buckets and HHI concentration
                    </dt>
                    <dd className="mt-0.5">
                      DAI and USDS are grouped under Sky (DAI/USDS) to reflect the
                      active token migration. Herfindahl-Hirschman Index is
                      computed daily as the sum of squared issuer percentage shares
                      (0 to 10,000 scale; 2,500+ marks high concentration under
                      DOJ/FTC thresholds).
                    </dd>
                  </div>
                  <div>
                    <dt className="font-medium text-[#11161d]">
                      Storage and read-only serving
                    </dt>
                    <dd className="mt-0.5">
                      A scheduled GitHub Actions workflow runs{" "}
                      <code className="font-mono-meta text-[13px]">
                        npm run snapshot
                      </code>{" "}
                      daily, validates upstream payloads with Zod, writes atomically
                      to five relational SQLite tables (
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
                      ), and serves the web app strictly read-only.
                    </dd>
                  </div>
                  <div>
                    <dt className="font-medium text-[#11161d]">
                      Read-only JSON endpoints
                    </dt>
                    <dd className="mt-1 flex flex-wrap gap-4 text-[13px]">
                      <a
                        href="/api/snapshot"
                        className="font-mono-meta text-[#1d4ed8] underline underline-offset-2 hover:text-[#1e40af]"
                      >
                        GET /api/snapshot
                      </a>
                      <a
                        href="/api/health"
                        className="font-mono-meta text-[#1d4ed8] underline underline-offset-2 hover:text-[#1e40af]"
                      >
                        GET /api/health
                      </a>
                    </dd>
                  </div>
                </dl>
              </div>

              <div>
                <h3 className="text-[14px] font-semibold text-[#11161d]">
                  Per-rail RPC probe health and gas assumptions
                </h3>
                <div className="mt-3 overflow-x-auto border border-[#dce1e8]">
                  <table className="w-full min-w-[500px] border-collapse text-left text-[13px]">
                    <thead>
                      <tr className="border-b border-[#dce1e8] bg-[#f8f9fb] text-[#4a5565]">
                        <th className="py-2 pl-3 pr-2 font-medium">Rail</th>
                        <th className="px-2 py-2 font-medium">Status</th>
                        <th className="px-2 py-2 font-medium">Source</th>
                        <th className="px-2 py-2 text-right font-medium">
                          Latency
                        </th>
                        <th className="py-2 pl-2 pr-3 font-medium">
                          Transfer model
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#eef1f5]">
                      {transferCosts.map((tc) => {
                        const cfg = CHAIN_BY_SLUG.get(tc.chainSlug);
                        return (
                          <tr key={tc.chainSlug}>
                            <td className="whitespace-nowrap py-2 pl-3 pr-2 font-medium text-[#11161d]">
                              {tc.chainName}
                            </td>
                            <td className="px-2 py-2">
                              <span
                                className={`inline-block rounded-[3px] border px-1.5 py-0.5 font-mono-meta text-[12px] font-medium ${statusTone[tc.status]}`}
                              >
                                {tc.status}
                              </span>
                            </td>
                            <td className="px-2 py-2 font-mono-meta text-[#4a5565]">
                              {tc.rpcSource}
                            </td>
                            <td className="tabular-nums whitespace-nowrap px-2 py-2 text-right text-[#4a5565]">
                              {tc.latencyMs !== null ? `${tc.latencyMs} ms` : "n/a"}
                            </td>
                            <td className="py-2 pl-2 pr-3 text-[#4a5565]">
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
