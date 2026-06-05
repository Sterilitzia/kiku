import { NextResponse } from "next/server";
import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import { processMp3Buffer } from "@/lib/ingest";

export const runtime = "nodejs";
export const maxDuration = 300;

function runYtDlp(url: string, outDir: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const args = [
      "--quiet",
      "--no-warnings",
      "--no-playlist",
      "-x",
      "--audio-format",
      "mp3",
      "--audio-quality",
      "0",
      "--embed-thumbnail",
      "--add-metadata",
      "--print",
      "after_move:filepath",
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
      if (code === 0) {
        const filepath = out.trim().split("\n").pop()?.trim();
        if (!filepath) return reject(new Error("yt-dlp produced no path"));
        resolve(filepath);
      } else {
        reject(new Error(err.trim() || `yt-dlp exited ${code}`));
      }
    });
  });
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
    const filepath = await runYtDlp(url, tmp);
    const buf = await readFile(filepath);
    const song = await processMp3Buffer({
      buf,
      source: "youtube",
      source_url: url,
    });
    return NextResponse.json(song);
  } catch (e) {
    return new NextResponse((e as Error).message, { status: 500 });
  } finally {
    await rm(tmp, { recursive: true, force: true }).catch(() => {});
  }
}
