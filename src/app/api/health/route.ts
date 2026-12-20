import { NextResponse } from "next/server";
import { readLatestSnapshot } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const snapshot = readLatestSnapshot();
    if (!snapshot) {
      return NextResponse.json(
        { ok: false, error: "Snapshot database not initialized" },
        { status: 503 }
      );
    }
    return NextResponse.json(
      {
        ok: snapshot.run.status !== "failed",
        runId: snapshot.run.id,
        status: snapshot.run.status,
        completedAt: snapshot.run.completedAt,
        chainsOk: snapshot.run.chainsOk,
        chainsTotal: snapshot.run.chainsTotal,
        historyDays: snapshot.issuerHistory.length,
        rails: snapshot.transferCosts.map((c) => ({
          chain: c.chainSlug,
          status: c.status,
          rpcSource: c.rpcSource,
          latencyMs: c.latencyMs,
          observedAt: c.observedAt,
          errorMessage: c.errorMessage,
        })),
      },
      {
        headers: {
          "Cache-Control": "public, s-maxage=120, stale-while-revalidate=300",
        },
      }
    );
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : "Database read error",
      },
      { status: 500 }
    );
  }
}
