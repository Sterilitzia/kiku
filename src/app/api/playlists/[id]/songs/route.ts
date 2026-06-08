import { NextResponse } from "next/server";
import { getPlaylist, addSongsToPlaylist } from "@/lib/db";

export const runtime = "nodejs";

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const playlist = getPlaylist(id);
  if (!playlist) return new NextResponse("not found", { status: 404 });

  let body: { songIds?: unknown };
  try {
    body = await req.json();
  } catch {
    return new NextResponse("bad json", { status: 400 });
  }
  if (!Array.isArray(body.songIds)) {
    return new NextResponse("songIds[] required", { status: 400 });
  }
  const songIds = body.songIds.filter(
    (x): x is string => typeof x === "string"
  );
  if (songIds.length === 0) {
    return new NextResponse("songIds[] empty", { status: 400 });
  }
  const added = addSongsToPlaylist(id, songIds);
  return NextResponse.json({ ok: true, added });
}
