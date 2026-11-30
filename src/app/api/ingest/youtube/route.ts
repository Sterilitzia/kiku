import { NextResponse } from "next/server";
import { mkdtemp, rm } from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import { ingestYouTubeVideo } from "@/lib/youtube";

export const runtime = "nodejs";
export const maxDuration = 300;

export async function POST(req: Request) {
  let url: unknown;
  try {
    ({ url } = await req.json());
  } catch {
    return new NextResponse("bad json", { status: 400 });
  }
  if (!url || typeof url !== "string") {
    return new NextResponse("missing url", { status: 400 });
  }

  const tmp = await mkdtemp(path.join(os.tmpdir(), "kiku-yt-"));
  try {
    const song = await ingestYouTubeVideo(url, path.join(tmp, "dl.%(ext)s"));
    return NextResponse.json(song);
  } catch (e) {
    return new NextResponse((e as Error).message, { status: 500 });
  } finally {
    await rm(tmp, { recursive: true, force: true }).catch(() => {});
  }
}
