import { NextResponse } from "next/server";
import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import {
  processAudioBuffer,
  formatFromPath,
  findThumbnailOnDisk,
  fetchCoverFromUrl,
} from "@/lib/ingest";

export const runtime = "nodejs";
export const maxDuration = 600;

// Number of yt-dlp processes to run in parallel. 5 saturates most home
// connections while staying under YouTube's bot-detection threshold.
const DOWNLOAD_CONCURRENCY = 5;

function execYtDlp(args: string[]): Promise<string> {
  return new Promise((resolve, reject) => {
    const p = spawn("yt-dlp", args, { stdio: ["ignore", "pipe", "pipe"] });
    let out = "";
    let err = "";
    p.stdout.on("data", (d) => (out += d.toString()));
    p.stderr.on("data", (d) => (err += d.toString()));
    p.on("error", reject);
    p.on("close", (code) => {
      if (code === 0) resolve(out);
      else reject(new Error(err.trim() || `yt-dlp exited ${code}`));
    });
  });
}

function withCookies(args: string[]): string[] {
  const browser = process.env.YT_COOKIES_FROM_BROWSER?.trim();
  if (!browser) return args;
  return [
    ...args.slice(0, -1),
    "--cookies-from-browser",
    browser,
    args[args.length - 1],
  ];
}

type FlatEntry = { id?: string; url?: string; title?: string };

async function probePlaylist(
  url: string
): Promise<{ title: string; videoUrls: string[] }> {
  const args = withCookies([
    "-J",
    "--flat-playlist",
    "--quiet",
    "--no-warnings",
    url,
  ]);
  const json = await execYtDlp(args);
  const data = JSON.parse(json) as {
    title?: string;
    entries?: FlatEntry[];
  };
  if (!data.entries || data.entries.length === 0) {
    throw new Error("URL doesn't appear to contain a playlist");
  }
  const videoUrls = data.entries
    .map(
      (e) =>
        e.url || (e.id ? `https://www.youtube.com/watch?v=${e.id}` : null)
    )
    .filter((u): u is string => !!u);
  return {
    title: data.title?.trim() || "Untitled Album",
    videoUrls,
  };
}

type Downloaded = {
  videoUrl: string;
  filepath: string;
  thumbnailUrl: string | null;
};

async function downloadOne(
  videoUrl: string,
  outDir: string,
  idx: number
): Promise<Downloaded> {
  const out = path.join(
    outDir,
    `${String(idx).padStart(3, "0")}_%(id)s.%(ext)s`
  );
  const args = withCookies([
    "--quiet",
    "--no-warnings",
    "--no-playlist",
    "-f",
    "bestaudio[ext=m4a]/bestaudio",
    "--add-metadata",
    "--no-mtime",
    // Write the cover next to the audio file. Disk lookup after.
    "--write-thumbnail",
    "--print",
    "after_move:%(filepath)s",
    "--print",
    "after_move:%(thumbnail)s",
    "-o",
    out,
    videoUrl,
  ]);
  const stdout = await execYtDlp(args);
  const lines = stdout.trim().split("\n").filter(Boolean);
  const filepath = lines[0];
  const thumbnailUrl = lines[1] && lines[1] !== "NA" ? lines[1] : null;
  if (!filepath) throw new Error(`no filepath for ${videoUrl}`);
  return { videoUrl, filepath, thumbnailUrl };
}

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
  await Promise.all(
    Array.from({ length: Math.min(concurrency, items.length) }, worker)
  );
  return results;
}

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

  const tmp = await mkdtemp(path.join(os.tmpdir(), "kiku-ytalbum-"));
  try {
    const { title: playlistTitle, videoUrls } = await probePlaylist(url);

    const downloads = await mapConcurrent(
      videoUrls,
      DOWNLOAD_CONCURRENCY,
      (vu, i) => downloadOne(vu, tmp, i + 1)
    );

    // For each track: read file, find its cover, ingest. All in parallel.
    const songs = await Promise.all(
      downloads.map(async ({ videoUrl, filepath, thumbnailUrl }) => {
        const [buf, diskCover] = await Promise.all([
          readFile(filepath),
          findThumbnailOnDisk(filepath),
        ]);
        const externalCover =
          diskCover ?? (await fetchCoverFromUrl(thumbnailUrl));
        return processAudioBuffer({
          buf,
          format: formatFromPath(filepath),
          source: "youtube",
          // Per-video URL so future backfill/refetch is possible.
          source_url: videoUrl,
          overrideAlbum: playlistTitle,
          externalCover,
        });
      })
    );

    return NextResponse.json({ album: playlistTitle, songs });
  } catch (e) {
    return new NextResponse((e as Error).message, { status: 500 });
  } finally {
    await rm(tmp, { recursive: true, force: true }).catch(() => {});
  }
}
