import { NextResponse } from "next/server";
import { getSong, deleteSong, updateSong } from "@/lib/db";
import { deleteObject } from "@/lib/storage";
import { invalidateDitherCache } from "@/lib/dither";

export const runtime = "nodejs";

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const song = getSong(id);
  if (!song) return new NextResponse("not found", { status: 404 });
  await deleteObject(song.storage_key).catch(() => {});
  if (song.cover_url) {
    await deleteObject(`covers/${id}`).catch(() => {});
    invalidateDitherCache(id);
  }
  deleteSong(id);
  return new NextResponse(null, { status: 204 });
}

type PatchBody = {
  title?: string;
  artist?: string | null;
  album?: string | null;
};

function cleanField(v: unknown): string | null | undefined {
  if (v === undefined) return undefined;
  if (v === null) return null;
  if (typeof v !== "string") return undefined;
  const trimmed = v.trim();
  return trimmed === "" ? null : trimmed;
}

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const song = getSong(id);
  if (!song) return new NextResponse("not found", { status: 404 });

  let body: PatchBody;
  try {
    body = (await req.json()) as PatchBody;
  } catch {
    return new NextResponse("bad json", { status: 400 });
  }

  const fields: { title?: string; artist?: string | null; album?: string | null } =
    {};
  const title = cleanField(body.title);
  const artist = cleanField(body.artist);
  const album = cleanField(body.album);
  if (title !== undefined) {
    if (title === null)
      return new NextResponse("title cannot be empty", { status: 400 });
    fields.title = title;
  }
  if (artist !== undefined) fields.artist = artist;
  if (album !== undefined) fields.album = album;

  if (Object.keys(fields).length === 0) {
    return new NextResponse("no fields to update", { status: 400 });
  }
  updateSong(id, fields);
  return NextResponse.json({ ok: true });
}
