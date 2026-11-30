import "server-only";
import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { getObjectCached } from "./storage";

// Server-side Atkinson dithering. Each 1-bit cover is rendered once per
// (song, resolution), cached as a PNG under .data, and served with an immutable
// cache header, so the client just shows a plain <img>.

const CACHE_DIR = path.join(process.cwd(), ".data", "covers-dithered");

// Clamp resolution to a sane band so a crafted query string can't ask us to
// dither a huge canvas (CPU) or a degenerate 0px one.
const MIN_RES = 32;
const MAX_RES = 1024;

function clampRes(res: number): number {
  if (!Number.isFinite(res)) return 320;
  return Math.min(MAX_RES, Math.max(MIN_RES, Math.round(res)));
}

function cachePath(id: string, res: number): string {
  return path.join(CACHE_DIR, `${id}@${res}.png`);
}

// Atkinson dither: 1-bit error diffusion to 6 neighbours, 1/8 of the error
// each (6/8 diffused, 2/8 lost). Accumulates in an Int16Array so diffused
// error doesn't wrap around a Uint8.
const OFFSETS: ReadonlyArray<readonly [number, number]> = [
  [1, 0],
  [2, 0],
  [-1, 1],
  [0, 1],
  [1, 1],
  [0, 2],
];

function atkinson(gray: Uint8Array, w: number, h: number): Uint8Array {
  const buf = new Int16Array(gray.length);
  for (let i = 0; i < gray.length; i++) buf[i] = gray[i];
  const out = new Uint8Array(gray.length);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const old = buf[i];
      const next = old < 128 ? 0 : 255;
      out[i] = next;
      const err = (old - next) >> 3;
      for (const [dx, dy] of OFFSETS) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || nx >= w || ny < 0 || ny >= h) continue;
        const j = ny * w + nx;
        const v = buf[j] + err;
        buf[j] = v < 0 ? 0 : v > 255 ? 255 : v;
      }
    }
  }
  return out;
}

async function render(source: Buffer, res: number): Promise<Buffer> {
  // Fit within res x res (preserving aspect) and flatten to one gray channel.
  const { data, info } = await sharp(source)
    .resize(res, res, { fit: "inside" })
    .removeAlpha()
    .toColourspace("b-w")
    .raw()
    .toBuffer({ resolveWithObject: true });

  const dithered = atkinson(
    new Uint8Array(data.buffer, data.byteOffset, data.byteLength),
    info.width,
    info.height
  );

  return sharp(Buffer.from(dithered), {
    raw: { width: info.width, height: info.height, channels: 1 },
  })
    .png({ compressionLevel: 9, palette: true, colours: 2 })
    .toBuffer();
}

// Returns the dithered PNG bytes for a cover, generating and caching on first
// request. Concurrent first-hits may render twice; that's harmless (idempotent
// output, last write wins) and not worth a lock for a single-user app.
export async function getDitheredCover(
  id: string,
  resolution: number
): Promise<Buffer> {
  const res = clampRes(resolution);
  const file = cachePath(id, res);
  try {
    return await fsp.readFile(file);
  } catch {
    // Not cached yet — fall through and generate.
  }

  const { data } = await getObjectCached(`covers/${id}`);
  const png = await render(data, res);

  await fsp.mkdir(CACHE_DIR, { recursive: true });
  await fsp.writeFile(file, png).catch(() => {
    // Disk cache is best-effort; still serve the bytes we just rendered.
  });
  return png;
}

// Drop every cached resolution for a cover (called when the underlying cover
// is deleted). Best-effort and synchronous-safe — a leftover file only wastes
// a little disk.
export function invalidateDitherCache(id: string): void {
  let entries: string[];
  try {
    entries = fs.readdirSync(CACHE_DIR);
  } catch {
    return;
  }
  const prefix = `${id}@`;
  for (const name of entries) {
    if (name.startsWith(prefix)) {
      try {
        fs.unlinkSync(path.join(CACHE_DIR, name));
      } catch {}
    }
  }
}
