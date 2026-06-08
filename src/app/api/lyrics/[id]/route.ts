import { NextResponse } from "next/server";
import { getSong, getLyrics, saveLyrics } from "@/lib/db";
import { fetchLyrics, parseLRC } from "@/lib/lyrics";

export const runtime = "nodejs";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const song = getSong(id);
  if (!song) return new NextResponse("not found", { status: 404 });

  let row = getLyrics(id);
  if (row === null) {
    const fresh = await fetchLyrics(song);
    saveLyrics(id, fresh.synced, fresh.plain);
    row = fresh;
  }

  const synced = row.synced ? parseLRC(row.synced) : null;
  return NextResponse.json({
    synced: synced && synced.length > 0 ? synced : null,
    plain: row.plain,
  });
}
