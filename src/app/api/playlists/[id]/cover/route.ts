import { NextResponse } from "next/server";
import { getPlaylist, updatePlaylist } from "@/lib/db";
import {
  putObject,
  deleteObject,
  getObjectCached,
  invalidateObjectCache,
} from "@/lib/r2";

export const runtime = "nodejs";

const MAX_BYTES = 8 * 1024 * 1024; // 8 MB cap for a cover

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const playlist = getPlaylist(id);
  if (!playlist || !playlist.cover_key) {
    return new NextResponse("not found", {
      status: 404,
      headers: { "Cache-Control": "no-store" },
    });
  }
  try {
    const { data, contentType } = await getObjectCached(playlist.cover_key);
    return new NextResponse(data as unknown as BodyInit, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        // 10 min cache — long enough for tab nav to be instant, short
        // enough that a cover re-upload appears within minutes.
        "Cache-Control": "public, max-age=600",
        "Content-Length": String(data.byteLength),
      },
    });
  } catch (e) {
    return new NextResponse((e as Error).message, { status: 502 });
  }
}

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const playlist = getPlaylist(id);
  if (!playlist) return new NextResponse("not found", { status: 404 });

  const ct = req.headers.get("content-type") || "";
  if (!ct.includes("multipart/form-data")) {
    return new NextResponse("expected multipart/form-data", { status: 400 });
  }
  const fd = await req.formData();
  const file = fd.get("file");
  if (!(file instanceof File)) {
    return new NextResponse("missing file", { status: 400 });
  }
  if (!file.type.startsWith("image/")) {
    return new NextResponse("not an image", { status: 400 });
  }
  if (file.size > MAX_BYTES) {
    return new NextResponse("image too large", { status: 413 });
  }
  const buf = Buffer.from(await file.arrayBuffer());

  const key = `playlists/${id}/cover`;
  await putObject(key, buf, file.type);
  updatePlaylist(id, { cover_key: key });
  // Drop the server-side bytes; next GET will fetch the new image.
  invalidateObjectCache(key);
  return new NextResponse(null, { status: 204 });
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
    updatePlaylist(id, { cover_key: null });
  }
  return new NextResponse(null, { status: 204 });
}
