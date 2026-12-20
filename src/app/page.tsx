import { DashboardClient } from "@/components/DashboardClient";
import { readLatestSnapshot } from "@/lib/db";

export const dynamic = "force-dynamic";

export default function HomePage() {
  const snapshot = readLatestSnapshot();

  if (!snapshot) {
    return (
      <main className="mx-auto max-w-[720px] px-6 py-16">
        <h1 className="text-[28px] font-bold tracking-[-0.02em] text-[#11161d]">
          Stablecoin Rails
        </h1>
        <p className="mt-3 text-[14px] text-[#4a5565]">
          No SQLite snapshot database was found at{" "}
          <code className="font-mono-meta text-[13px]">data/snapshots.db</code>.
          Generate an initial snapshot from the repository root:
        </p>
        <pre className="font-mono-meta mt-4 border border-[#dce1e8] bg-white p-4 text-[13px] text-[#11161d]">
          npm run snapshot
        </pre>
      </main>
    );
  }

  return <DashboardClient snapshot={snapshot} />;
}
