import { NextResponse } from "next/server";
import { readLatestSnapshot } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const snapshot = readLatestSnapshot();
    if (!snapshot) {
      return NextResponse.json(
        { error: "No SQLite snapshot available. Run `npm run snapshot` first." },
        { status: 503 }
      );
    }
    return NextResponse.json(snapshot, {
      headers: {
        "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600",
      },
    });
  } catch (err) {
    return NextResponse.json(
      {
        error: "Failed to read snapshot database",
        detail: err instanceof Error ? err.message : "Unknown error",
      },
      { status: 500 }
    );
  }
}
