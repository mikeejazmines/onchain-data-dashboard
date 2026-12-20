import { TRACKED_CHAINS } from "../src/lib/chains";
import { readLatestSnapshot, resolveDbPath } from "../src/lib/db";
import { formatSignedUsdCompact, formatUsdCompact } from "../src/lib/format";

function main() {
  const dbPath = resolveDbPath();
  const snapshot = readLatestSnapshot(dbPath);
  if (!snapshot) {
    console.error(`No snapshot found in ${dbPath}`);
    process.exit(1);
  }

  const failures: string[] = [];

  if (snapshot.chains.length !== TRACKED_CHAINS.length) {
    failures.push(
      `Expected ${TRACKED_CHAINS.length} chain rows, got ${snapshot.chains.length}`
    );
  }
  if (snapshot.run.totalSupplyUsd <= 0) {
    failures.push(`Expected positive total supply, got ${snapshot.run.totalSupplyUsd}`);
  }
  if (snapshot.run.hhi <= 0 || snapshot.run.hhi > 10_000) {
    failures.push(`HHI out of bounds [0, 10000]: ${snapshot.run.hhi}`);
  }
  if (snapshot.issuerHistory.length < 30) {
    failures.push(
      `Expected at least 30 days of issuer history, got ${snapshot.issuerHistory.length}`
    );
  }
  if (snapshot.transferCosts.length !== TRACKED_CHAINS.length) {
    failures.push(
      `Expected ${TRACKED_CHAINS.length} transfer cost rows, got ${snapshot.transferCosts.length}`
    );
  }
  if (snapshot.takeaways.length !== 3) {
    failures.push(`Expected 3 auto-generated takeaways, got ${snapshot.takeaways.length}`);
  }

  for (const chain of snapshot.chains) {
    if (chain.supplyUsd <= 0) {
      failures.push(`Expected positive supply for ${chain.chainName}, got ${chain.supplyUsd}`);
    }
  }
  for (const tc of snapshot.transferCosts) {
    if (tc.errorMessage && /https?:\/\//i.test(tc.errorMessage)) {
      failures.push(`Unsanitized URL found in error_message for ${tc.chainSlug}`);
    }
  }

  if (failures.length > 0) {
    console.error("SQLite snapshot verification FAILED:");
    for (const f of failures) console.error(`  - ${f}`);
    process.exit(1);
  }

  console.log(
    `SQLite snapshot verified: run #${snapshot.run.id} | ${formatUsdCompact(snapshot.run.totalSupplyUsd)} supply | ${formatSignedUsdCompact(snapshot.run.totalNetFlow30dUsd)} 30d flow | ${snapshot.run.chainsOk}/${snapshot.run.chainsTotal} RPC rails OK | ${snapshot.issuerHistory.length}d history`
  );
}

main();
