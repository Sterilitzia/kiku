import { NextResponse } from "next/server";
import { getSong, deleteSong } from "@/lib/db";
import { deleteObject } from "@/lib/r2";

export const runtime = "nodejs";

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const song = getSong(id);
  if (!song) return new NextResponse("not found", { status: 404 });

  // Best-effort: don't block DB cleanup on R2 hiccups.
  await deleteObject(song.storage_key).catch(() => {});
  if (song.cover_url) {
    await deleteObject(`covers/${id}`).catch(() => {});
  }
  deleteSong(id);
  return new NextResponse(null, { status: 204 });
}
