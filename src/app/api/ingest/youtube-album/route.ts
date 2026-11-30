import { NextResponse } from "next/server";
import { mkdtemp, rm } from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import { ingestYouTubeVideo, probePlaylist } from "@/lib/youtube";

export const runtime = "nodejs";
export const maxDuration = 600;

// Saturates most home connections while staying under YouTube's
// bot-detection threshold.
const DOWNLOAD_CONCURRENCY = 5;

async function mapConcurrent<T, U>(
  items: T[],
  concurrency: number,
  fn: (item: T, index: number) => Promise<U>
): Promise<U[]> {
  const results: U[] = new Array(items.length);
  let cursor = 0;
  async function worker() {
    while (cursor < items.length) {
      const i = cursor++;
      results[i] = await fn(items[i], i);
    }
  }
  await Promise.all(Array.from({ length: concurrency }, worker));
  return results;
}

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

  const tmp = await mkdtemp(path.join(os.tmpdir(), "kiku-ytalbum-"));
  try {
    const { title, videoUrls } = await probePlaylist(url);
    const songs = await mapConcurrent(videoUrls, DOWNLOAD_CONCURRENCY, (videoUrl, i) =>
      ingestYouTubeVideo(
        videoUrl,
        path.join(tmp, `${String(i + 1).padStart(3, "0")}_%(id)s.%(ext)s`),
        { overrideAlbum: title }
      )
    );
    return NextResponse.json({ album: title, songs });
  } catch (e) {
    return new NextResponse((e as Error).message, { status: 500 });
  } finally {
    await rm(tmp, { recursive: true, force: true }).catch(() => {});
  }
}
