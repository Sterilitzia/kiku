import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { putObject } from "@/lib/r2";
import { readMp3Meta } from "@/lib/metadata";
import { insertSong } from "@/lib/db";
import type { Song } from "@/lib/types";

export const runtime = "nodejs";

const MAX_BYTES = 100 * 1024 * 1024; // 100MB cap

export async function POST(req: Request) {
  let url: string;
  try {
    ({ url } = await req.json());
  } catch {
    return new NextResponse("bad json", { status: 400 });
  }
  if (!url || typeof url !== "string") {
    return new NextResponse("missing url", { status: 400 });
  }

  let res: Response;
  try {
    res = await fetch(url);
  } catch (e) {
    return new NextResponse(`fetch failed: ${(e as Error).message}`, {
      status: 502,
    });
  }
  if (!res.ok) {
    return new NextResponse(`upstream ${res.status}`, { status: 502 });
  }

  const cl = Number(res.headers.get("content-length") ?? 0);
  if (cl && cl > MAX_BYTES) {
    return new NextResponse("file too large", { status: 413 });
  }

  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.byteLength > MAX_BYTES) {
    return new NextResponse("file too large", { status: 413 });
  }

  const meta = await readMp3Meta(buf);
  const id = randomUUID();
  const storage_key = `songs/${id}.mp3`;

  await putObject(storage_key, buf, "audio/mpeg");

  let cover_url: string | null = null;
  if (meta.cover) {
    await putObject(`covers/${id}`, meta.cover.data, meta.cover.mime);
    cover_url = `/api/cover/${id}`;
  }

  const fallbackTitle = decodeURIComponent(
    url.split("/").pop()?.replace(/\.mp3$/i, "") ?? "untitled"
  );

  const song: Song = {
    id,
    title: meta.title || fallbackTitle,
    artist: meta.artist,
    album: meta.album,
    duration: meta.duration,
    cover_url,
    storage_key,
    source: "url",
    source_url: url,
    added_at: Date.now(),
  };
  insertSong(song);
  return NextResponse.json(song);
}
