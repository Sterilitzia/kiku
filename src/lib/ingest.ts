import "server-only";
import { readFile } from "node:fs/promises";

const THUMB_CANDIDATES: Array<{ ext: string; mime: string }> = [
  { ext: "jpg", mime: "image/jpeg" },
  { ext: "jpeg", mime: "image/jpeg" },
  { ext: "webp", mime: "image/webp" },
  { ext: "png", mime: "image/png" },
];

// Looks for a thumbnail file written alongside the audio file by
// yt-dlp --write-thumbnail. Same stem, just a different image extension.
export async function findThumbnailOnDisk(
  audioPath: string
): Promise<{ data: Buffer; mime: string } | null> {
  const stem = audioPath.replace(/\.[^.]+$/, "");
  for (const { ext, mime } of THUMB_CANDIDATES) {
    try {
      const buf = await readFile(`${stem}.${ext}`);
      if (buf.byteLength > 0) return { data: buf, mime };
    } catch {}
  }
  return null;
}

export async function fetchCoverFromUrl(
  url: string | null
): Promise<{ data: Buffer; mime: string } | null> {
  if (!url) return null;
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(7000) });
    if (!r.ok) return null;
    const mime = r.headers.get("content-type") || "image/jpeg";
    if (!mime.startsWith("image/")) return null;
    return { data: Buffer.from(await r.arrayBuffer()), mime };
  } catch {
    return null;
  }
}
import { randomUUID } from "node:crypto";
import path from "node:path";
import { putObject } from "./r2";
import { readAudioMeta, type ParsedMeta } from "./metadata";
import { insertSong } from "./db";
import { lookupSong } from "./itunes";
import type { Song } from "./types";

export type AudioFormat = { ext: string; mime: string };

export const FMT_MP3: AudioFormat = { ext: "mp3", mime: "audio/mpeg" };
export const FMT_M4A: AudioFormat = { ext: "m4a", mime: "audio/mp4" };

const EXT_TO_FORMAT: Record<string, AudioFormat> = {
  mp3: FMT_MP3,
  m4a: FMT_M4A,
  mp4: FMT_M4A,
  webm: { ext: "webm", mime: "audio/webm" },
  opus: { ext: "opus", mime: "audio/opus" },
  ogg: { ext: "ogg", mime: "audio/ogg" },
};

export function formatFromPath(p: string): AudioFormat {
  const ext = path.extname(p).slice(1).toLowerCase();
  return EXT_TO_FORMAT[ext] ?? FMT_MP3;
}

type ProcessOpts = {
  buf: Buffer;
  format: AudioFormat;
  source: "url" | "youtube";
  source_url: string;
  overrideAlbum?: string;
  fallbackTitle?: string;
  // Pre-fetched cover (e.g. yt-dlp thumbnail) used when the file itself has none.
  externalCover?: { data: Buffer; mime: string } | null;
};

export async function processAudioBuffer(opts: ProcessOpts): Promise<Song> {
  const meta = await readAudioMeta(opts.buf, opts.format.mime);
  const title = meta.title || opts.fallbackTitle || "untitled";
  let artist = meta.artist;
  let album = opts.overrideAlbum ?? meta.album;
  let cover: ParsedMeta["cover"] = meta.cover ?? opts.externalCover ?? null;

  // Skip external lookup when album is already known (album-ingest path):
  // yt-dlp's --add-metadata reliably gives artist, and the playlist title is
  // the album, so the lookup just costs latency.
  const needsLookup =
    !opts.overrideAlbum && (!album || !artist || !cover);
  if (needsLookup) {
    const hit = await lookupSong(title, artist);
    if (hit) {
      album = album || hit.album;
      artist = artist || hit.artist;
      if (!cover && hit.artworkUrl) {
        try {
          const r = await fetch(hit.artworkUrl, {
            signal: AbortSignal.timeout(6000),
          });
          if (r.ok) {
            cover = {
              data: Buffer.from(await r.arrayBuffer()),
              mime: "image/jpeg",
            };
          }
        } catch {}
      }
    }
  }

  const id = randomUUID();
  const storage_key = `songs/${id}.${opts.format.ext}`;
  await putObject(storage_key, opts.buf, opts.format.mime);

  let cover_url: string | null = null;
  if (cover) {
    await putObject(`covers/${id}`, cover.data, cover.mime);
    cover_url = `/api/cover/${id}`;
  }

  const song: Song = {
    id,
    title,
    artist,
    album,
    duration: meta.duration,
    cover_url,
    storage_key,
    liked_at: null,
    source: opts.source,
    source_url: opts.source_url,
    added_at: Date.now(),
  };
  insertSong(song);
  return song;
}

// Back-compat shim — callers still using the old name keep working.
export async function processMp3Buffer(opts: {
  buf: Buffer;
  source: "url" | "youtube";
  source_url: string;
  overrideAlbum?: string;
  fallbackTitle?: string;
}): Promise<Song> {
  return processAudioBuffer({ ...opts, format: FMT_MP3 });
}
