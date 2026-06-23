import { NextResponse } from "next/server";
import { getSong } from "@/lib/db";
import { getObjectCached } from "@/lib/r2";

export const runtime = "nodejs";

// Proxies song cover bytes from R2 with a long browser cache. Each cover
// is keyed by song id and treated as immutable for the session — songs
// don't change cover after ingest.
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const song = getSong(id);
  if (!song || !song.cover_url) {
    return new NextResponse("not found", {
      status: 404,
      headers: { "Cache-Control": "no-store" },
    });
  }
  try {
    const { data, contentType } = await getObjectCached(`covers/${id}`);
    return new NextResponse(data as unknown as BodyInit, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        // 24 hours; browser uses cache, no re-render on tab navigation.
        "Cache-Control": "public, max-age=86400",
        "Content-Length": String(data.byteLength),
      },
    });
  } catch (e) {
    return new NextResponse((e as Error).message, { status: 502 });
  }
}
