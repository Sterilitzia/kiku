import { NextResponse } from "next/server";
import { getPlaylist, removeSongFromPlaylist } from "@/lib/db";

export const runtime = "nodejs";

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string; songId: string }> }
) {
  const { id, songId } = await params;
  const playlist = getPlaylist(id);
  if (!playlist) return new NextResponse("not found", { status: 404 });
  removeSongFromPlaylist(id, songId);
  return new NextResponse(null, { status: 204 });
}
