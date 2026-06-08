import "server-only";
import { parseBuffer } from "music-metadata";

export type ParsedMeta = {
  title: string | null;
  artist: string | null;
  album: string | null;
  duration: number | null;
  cover: { data: Buffer; mime: string } | null;
};

// Works for mp3 (audio/mpeg), m4a/mp4 (audio/mp4), webm, opus, ogg.
// Pass the matching mime so music-metadata picks the right parser fast.
export async function readAudioMeta(
  buf: Buffer,
  mimeType?: string
): Promise<ParsedMeta> {
  try {
    const m = await parseBuffer(buf, mimeType ? { mimeType } : undefined);
    const pic = m.common.picture?.[0];
    return {
      title: m.common.title ?? null,
      artist: m.common.artist ?? null,
      album: m.common.album ?? null,
      duration: m.format.duration ?? null,
      cover: pic
        ? { data: Buffer.from(pic.data), mime: pic.format ?? "image/jpeg" }
        : null,
    };
  } catch {
    return {
      title: null,
      artist: null,
      album: null,
      duration: null,
      cover: null,
    };
  }
}

// Kept for any callers still importing the old name.
export const readMp3Meta = readAudioMeta;
