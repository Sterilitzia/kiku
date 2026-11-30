import "server-only";
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import path from "node:path";
import { putObject, primeObjectCache } from "./storage";
import { readAudioMeta } from "./metadata";
import { insertSong, updateSong } from "./db";
import { lookupSong } from "./itunes";
import type { Song } from "./types";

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
      // Runtime temp path from yt-dlp; tell the file tracer not to follow it.
      const buf = await readFile(/*turbopackIgnore: true*/ `${stem}.${ext}`);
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

type AudioFormat = { ext: string; mime: string };

const FMT_MP3: AudioFormat = { ext: "mp3", mime: "audio/mpeg" };
const FMT_M4A: AudioFormat = { ext: "m4a", mime: "audio/mp4" };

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

// Prefers the URL's file extension, then the server's Content-Type.
export function formatFromUrl(url: string, contentType: string | null): AudioFormat {
  const ext = path.extname(new URL(url).pathname).slice(1).toLowerCase();
  if (EXT_TO_FORMAT[ext]) return EXT_TO_FORMAT[ext];
  const mime = contentType?.split(";")[0].trim().toLowerCase();
  if (mime === "audio/x-m4a") return FMT_M4A;
  return Object.values(EXT_TO_FORMAT).find((f) => f.mime === mime) ?? FMT_MP3;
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
  const artist = meta.artist;
  const album = opts.overrideAlbum ?? meta.album;
  const cover = meta.cover ?? opts.externalCover ?? null;

  const id = randomUUID();
  const storage_key = `songs/${id}.${opts.format.ext}`;

  // Prime the in-memory cover cache before awaiting so the first
  // /api/cover/[id] hit doesn't wait on storage.
  const uploads: Promise<unknown>[] = [
    putObject(storage_key, opts.buf, opts.format.mime),
  ];
  let cover_url: string | null = null;
  if (cover) {
    primeObjectCache(`covers/${id}`, cover.data, cover.mime);
    uploads.push(putObject(`covers/${id}`, cover.data, cover.mime));
    cover_url = `/api/cover/${id}`;
  }
  await Promise.all(uploads);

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

  // iTunes/MusicBrainz enrichment runs in the background — yt-dlp's metadata
  // is usually enough to play the song immediately, and the lookup adds 1-3s
  // of latency the user shouldn't have to wait for. Skip on album ingest
  // (the playlist title is the album, and per-track artist is already set).
  const needsLookup =
    !opts.overrideAlbum && (!album || !artist || !cover);
  if (needsLookup) {
    void enrichSongInBackground({
      id,
      title,
      hasArtist: !!artist,
      hasAlbum: !!album,
      hasCover: !!cover,
      currentArtist: artist,
    });
  }

  return song;
}

type EnrichArgs = {
  id: string;
  title: string;
  hasArtist: boolean;
  hasAlbum: boolean;
  hasCover: boolean;
  currentArtist: string | null;
};

async function enrichSongInBackground(args: EnrichArgs): Promise<void> {
  try {
    const hit = await lookupSong(args.title, args.currentArtist);
    if (!hit) return;

    const updates: {
      artist?: string | null;
      album?: string | null;
      cover_url?: string | null;
    } = {};
    if (!args.hasArtist && hit.artist) updates.artist = hit.artist;
    if (!args.hasAlbum && hit.album) updates.album = hit.album;

    if (!args.hasCover && hit.artworkUrl) {
      try {
        const r = await fetch(hit.artworkUrl, {
          signal: AbortSignal.timeout(6000),
        });
        if (r.ok) {
          const data = Buffer.from(await r.arrayBuffer());
          const mime = r.headers.get("content-type") ?? "image/jpeg";
          primeObjectCache(`covers/${args.id}`, data, mime);
          await putObject(`covers/${args.id}`, data, mime);
          updates.cover_url = `/api/cover/${args.id}`;
        }
      } catch {}
    }

    if (Object.keys(updates).length > 0) updateSong(args.id, updates);
  } catch (e) {
    console.warn(`[kiku] enrichment failed for ${args.id}:`, e);
  }
}

