import { NextResponse } from "next/server";
import { storageBackend, storageUsage } from "@/lib/storage";

export const runtime = "nodejs";

// Walking the bucket or media folder takes a moment; ingest is the only
// mutator, so a few minutes of staleness is fine.
const TTL_MS = 5 * 60 * 1000;
let cache: { usedBytes: number; capacityBytes: number | null; at: number } | null =
  null;

export async function GET() {
  try {
    if (!cache || Date.now() - cache.at > TTL_MS) {
      cache = { ...(await storageUsage()), at: Date.now() };
    }
    return NextResponse.json({
      backend: storageBackend(),
      usedBytes: cache.usedBytes,
      capacityBytes: cache.capacityBytes,
    });
  } catch (e) {
    return new NextResponse((e as Error).message, { status: 502 });
  }
}
