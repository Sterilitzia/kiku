import { NextResponse } from "next/server";
import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import { processAudioBuffer, formatFromPath } from "@/lib/ingest";

export const runtime = "nodejs";
export const maxDuration = 300;

type YtResult = { filepath: string; thumbnailUrl: string | null };

function runYtDlp(url: string, outDir: string): Promise<YtResult> {
  return new Promise((resolve, reject) => {
    const args = [
      "--quiet",
      "--no-warnings",
      "--no-playlist",
      "-f",
      "bestaudio[ext=m4a]/bestaudio",
      "--add-metadata",
      "--no-mtime",
      "--print",
      "after_move:%(filepath)s",
      "--print",
      "after_move:%(thumbnail)s",
      "-o",
      path.join(outDir, "dl.%(ext)s"),
    ];
    const browser = process.env.YT_COOKIES_FROM_BROWSER?.trim();
    if (browser) args.push("--cookies-from-browser", browser);
    args.push(url);

    const p = spawn("yt-dlp", args, { stdio: ["ignore", "pipe", "pipe"] });
    let out = "";
    let err = "";
    p.stdout.on("data", (d) => (out += d.toString()));
    p.stderr.on("data", (d) => (err += d.toString()));
    p.on("error", reject);
    p.on("close", (code) => {
      if (code !== 0) {
        return reject(new Error(err.trim() || `yt-dlp exited ${code}`));
      }
      const lines = out.trim().split("\n").filter(Boolean);
      const filepath = lines[0];
      const thumbnailUrl = lines[1] && lines[1] !== "NA" ? lines[1] : null;
      if (!filepath) return reject(new Error("yt-dlp produced no path"));
      resolve({ filepath, thumbnailUrl });
    });
  });
}

async function fetchCover(
  url: string | null
): Promise<{ data: Buffer; mime: string } | null> {
  if (!url) return null;
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(7000) });
    if (!r.ok) return null;
    const mime = r.headers.get("content-type") || "image/jpeg";
    return { data: Buffer.from(await r.arrayBuffer()), mime };
  } catch {
    return null;
  }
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

  const tmp = await mkdtemp(path.join(os.tmpdir(), "kiku-yt-"));
  try {
    const { filepath, thumbnailUrl } = await runYtDlp(url, tmp);
    const [buf, externalCover] = await Promise.all([
      readFile(filepath),
      fetchCover(thumbnailUrl),
    ]);
    const song = await processAudioBuffer({
      buf,
      format: formatFromPath(filepath),
      source: "youtube",
      source_url: url,
      externalCover,
    });
    return NextResponse.json(song);
  } catch (e) {
    return new NextResponse((e as Error).message, { status: 500 });
  } finally {
    await rm(tmp, { recursive: true, force: true }).catch(() => {});
  }
}
