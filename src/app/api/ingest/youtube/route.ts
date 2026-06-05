import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import { putObject } from "@/lib/r2";
import { readMp3Meta } from "@/lib/metadata";
import { insertSong } from "@/lib/db";
import type { Song } from "@/lib/types";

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
      url,
    ];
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
    const meta = await readMp3Meta(buf);

    const id = randomUUID();
    const storage_key = `songs/${id}.mp3`;
    await putObject(storage_key, buf, "audio/mpeg");

    let cover_url: string | null = null;
    if (meta.cover) {
      await putObject(`covers/${id}`, meta.cover.data, meta.cover.mime);
      cover_url = `/api/cover/${id}`;
    }

    const song: Song = {
      id,
      title: meta.title || "untitled",
      artist: meta.artist,
      album: meta.album,
      duration: meta.duration,
      cover_url,
      storage_key,
      source: "youtube",
      source_url: url,
      added_at: Date.now(),
    };
    insertSong(song);
    return NextResponse.json(song);
  } catch (e) {
    return new NextResponse((e as Error).message, { status: 500 });
  } finally {
    await rm(tmp, { recursive: true, force: true }).catch(() => {});
  }
}
