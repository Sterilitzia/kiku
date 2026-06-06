import "server-only";
import { randomUUID } from "node:crypto";
import { putObject } from "./r2";
import { readMp3Meta, type ParsedMeta } from "./metadata";
import { insertSong } from "./db";
import { lookupSong } from "./itunes";
import type { Song } from "./types";

type ProcessOpts = {
  buf: Buffer;
  source: "url" | "youtube";
  source_url: string;
  // When set, forces the album field (e.g. playlist title for album ingest)
  overrideAlbum?: string;
  fallbackTitle?: string;
};

export async function processMp3Buffer(opts: ProcessOpts): Promise<Song> {
  const meta = await readMp3Meta(opts.buf);
  const title = meta.title || opts.fallbackTitle || "untitled";
  let artist = meta.artist;
  let album = opts.overrideAlbum ?? meta.album;
  let cover: ParsedMeta["cover"] = meta.cover;

  // Skip the external lookup when we already know the album (album-ingest
  // path) — yt-dlp's --add-metadata + --embed-thumbnail almost always gives
  // us artist + cover for YouTube, so the lookup just costs latency without
  // changing the result.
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
  const storage_key = `songs/${id}.mp3`;
  await putObject(storage_key, opts.buf, "audio/mpeg");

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
    source: opts.source,
    source_url: opts.source_url,
    added_at: Date.now(),
  };
  insertSong(song);
  return song;
}
