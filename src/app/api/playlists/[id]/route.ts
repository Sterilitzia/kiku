import { NextResponse } from "next/server";
import { getPlaylist, updatePlaylist, deletePlaylist } from "@/lib/db";
import { deleteObject } from "@/lib/storage";

export const runtime = "nodejs";

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const playlist = getPlaylist(id);
  if (!playlist) return new NextResponse("not found", { status: 404 });

  let body: { name?: unknown; description?: unknown };
  try {
    body = await req.json();
  } catch {
    return new NextResponse("bad json", { status: 400 });
  }
  const fields: { name?: string; description?: string | null } = {};
  if (typeof body.name === "string") {
    const n = body.name.trim();
    if (!n) return new NextResponse("name cannot be empty", { status: 400 });
    fields.name = n;
  }
  if (body.description === null) {
    fields.description = null;
  } else if (typeof body.description === "string") {
    const d = body.description.trim();
    fields.description = d === "" ? null : d;
  }
  if (Object.keys(fields).length === 0) {
    return new NextResponse("no fields", { status: 400 });
  }
  updatePlaylist(id, fields);
  return NextResponse.json({ ok: true });
}

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const playlist = getPlaylist(id);
  if (!playlist) return new NextResponse("not found", { status: 404 });
  if (playlist.cover_key) {
    await deleteObject(playlist.cover_key).catch(() => {});
  }
  deletePlaylist(id);
  return new NextResponse(null, { status: 204 });
}
