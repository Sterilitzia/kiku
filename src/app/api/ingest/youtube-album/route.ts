import { NextResponse } from "next/server";
import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import { processMp3Buffer } from "@/lib/ingest";

export const runtime = "nodejs";
export const maxDuration = 600;

type AlbumRun = { playlistTitle: string; files: string[] };

function runYtDlpAlbum(url: string, outDir: string): Promise<AlbumRun> {
  return new Promise((resolve, reject) => {
    const args = [
      "--quiet",
      "--no-warnings",
      "--yes-playlist",
      "-x",
      "--audio-format",
      "mp3",
      "--audio-quality",
      "0",
      "--embed-thumbnail",
      "--add-metadata",
      "--print",
      "after_move:%(playlist_title)s\t%(playlist_index)s\t%(filepath)s",
      "-o",
      path.join(outDir, "%(playlist_index)03d_%(id)s.%(ext)s"),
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
      const files: { idx: number; path: string }[] = [];
      let playlistTitle = "Untitled Album";
      for (const line of lines) {
        const [pt, idxStr, fp] = line.split("\t");
        if (pt && pt !== "NA") playlistTitle = pt;
        if (fp) files.push({ idx: parseInt(idxStr || "0", 10) || 0, path: fp.trim() });
      }
      files.sort((a, b) => a.idx - b.idx);
      resolve({ playlistTitle, files: files.map((f) => f.path) });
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

  const tmp = await mkdtemp(path.join(os.tmpdir(), "kiku-ytalbum-"));
  try {
    const { playlistTitle, files } = await runYtDlpAlbum(url, tmp);
    if (files.length === 0) {
      return new NextResponse("no tracks found at that URL", { status: 400 });
    }
    const songs = [];
    for (const fp of files) {
      const buf = await readFile(fp);
      const song = await processMp3Buffer({
        buf,
        source: "youtube",
        source_url: url,
        overrideAlbum: playlistTitle,
      });
      songs.push(song);
    }
    return NextResponse.json({ album: playlistTitle, songs });
  } catch (e) {
    return new NextResponse((e as Error).message, { status: 500 });
  } finally {
    await rm(tmp, { recursive: true, force: true }).catch(() => {});
  }
}
