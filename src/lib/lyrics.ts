import "server-only";
import type { Song } from "./types";

export type LrcLine = { time: number; text: string };

// [mm:ss.xx] text  or  [mm:ss.xxx] text  — multiple stamps per line allowed.
export function parseLRC(lrc: string): LrcLine[] {
  const lines: LrcLine[] = [];
  const tsRe = /\[(\d+):(\d+)(?:\.(\d+))?\]/g;
  for (const raw of lrc.split("\n")) {
    const stamps = [...raw.matchAll(tsRe)];
    if (stamps.length === 0) continue;
    const last = stamps[stamps.length - 1];
    const text = raw.slice((last.index ?? 0) + last[0].length).trim();
    for (const s of stamps) {
      const m = parseInt(s[1], 10);
      const sec = parseInt(s[2], 10);
      const fracStr = s[3] ?? "0";
      const frac = parseInt(fracStr, 10) / Math.pow(10, fracStr.length);
      lines.push({ time: m * 60 + sec + frac, text });
    }
  }
  return lines.sort((a, b) => a.time - b.time);
}

type LrclibHit = {
  syncedLyrics?: string | null;
  plainLyrics?: string | null;
  instrumental?: boolean;
};

const UA = "kiku/0.1 (personal-use)";

async function lrclibGet(p: {
  artist: string;
  track: string;
  album?: string;
  duration?: number;
}): Promise<LrclibHit | null> {
  const url = new URL("https://lrclib.net/api/get");
  url.searchParams.set("artist_name", p.artist);
  url.searchParams.set("track_name", p.track);
  if (p.album) url.searchParams.set("album_name", p.album);
  if (p.duration) url.searchParams.set("duration", String(p.duration));
  try {
    const res = await fetch(url.toString(), {
      signal: AbortSignal.timeout(8000),
      headers: { "User-Agent": UA },
    });
    if (!res.ok) return null;
    return (await res.json()) as LrclibHit;
  } catch {
    return null;
  }
}

async function lrclibSearch(p: {
  artist: string;
  track: string;
}): Promise<LrclibHit | null> {
  const url = new URL("https://lrclib.net/api/search");
  url.searchParams.set("track_name", p.track);
  url.searchParams.set("artist_name", p.artist);
  try {
    const res = await fetch(url.toString(), {
      signal: AbortSignal.timeout(8000),
      headers: { "User-Agent": UA },
    });
    if (!res.ok) return null;
    const arr = (await res.json()) as LrclibHit[];
    return arr[0] ?? null;
  } catch {
    return null;
  }
}

export async function fetchLyrics(
  song: Song
): Promise<{ synced: string | null; plain: string | null }> {
  if (!song.artist || !song.title) return { synced: null, plain: null };
  let hit = await lrclibGet({
    artist: song.artist,
    track: song.title,
    album: song.album ?? undefined,
    duration: song.duration ? Math.round(song.duration) : undefined,
  });
  if (!hit) {
    hit = await lrclibSearch({ artist: song.artist, track: song.title });
  }
  if (!hit) return { synced: null, plain: null };
  return {
    synced: hit.syncedLyrics?.trim() || null,
    plain: hit.plainLyrics?.trim() || null,
  };
}
