import { formatSignedUsdCompact, formatUsdCompact } from "../src/lib/format";
import { runSnapshotIngestion } from "../src/lib/ingest";

async function main() {
  console.log("Running Stablecoin Rails snapshot ingestion...");
  const summary = await runSnapshotIngestion();
  console.log(
    [
      `Snapshot #${summary.runId} complete (${summary.status}) in ${summary.durationMs}ms`,
      `  Tracked supply : ${formatUsdCompact(summary.totalSupplyUsd)}`,
      `  30d net flow   : ${formatSignedUsdCompact(summary.totalNetFlow30dUsd)}`,
      `  Issuer HHI     : ${summary.hhi.toFixed(1)}`,
      `  History points : ${summary.historyDays} days`,
      `  RPC rails OK   : ${summary.chainsOk}/${summary.chainsTotal}`,
    ].join("\n")
  );
}

main().catch((err) => {
  console.error("Snapshot ingestion failed:", err instanceof Error ? err.message : err);
  process.exit(1);
});
