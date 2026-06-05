import "server-only";
import { parseBuffer } from "music-metadata";

export type ParsedMeta = {
  title: string | null;
  artist: string | null;
  album: string | null;
  duration: number | null;
  cover: { data: Buffer; mime: string } | null;
};

export async function readMp3Meta(buf: Buffer): Promise<ParsedMeta> {
  try {
    const m = await parseBuffer(buf, { mimeType: "audio/mpeg" });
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
