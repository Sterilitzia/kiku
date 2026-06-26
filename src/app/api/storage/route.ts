import { NextResponse } from "next/server";
import { listBucketUsageBytes } from "@/lib/r2";

export const runtime = "nodejs";

// Listing the bucket is ~100-300ms; keep a short server-side memo so every
// page render doesn't re-walk it. Five minutes is well past how often this
// data could realistically change (ingest is the only mutator).
const TTL_MS = 5 * 60 * 1000;
let cache: { bytes: number; at: number } | null = null;

export async function GET() {
  if (cache && Date.now() - cache.at < TTL_MS) {
    return NextResponse.json({ usedBytes: cache.bytes, cached: true });
  }
  try {
    const bytes = await listBucketUsageBytes();
    cache = { bytes, at: Date.now() };
    return NextResponse.json({ usedBytes: bytes, cached: false });
  } catch (e) {
    return new NextResponse((e as Error).message, { status: 502 });
  }
}
