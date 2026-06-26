"use client";

import { useEffect, useRef, useState } from "react";

type Props = {
  src: string;
  alt: string;
  className?: string;
  // Max edge in pixels for the dither resolution. Smaller = chunkier dots,
  // faster. 320 is a good balance for ~160px album thumbs; bump to ~480 for
  // the larger right-player cover.
  resolution?: number;
};

// Atkinson dither — 1-bit error diffusion to 6 neighbors, diffusing 1/8 of the
// error each (so 6/8 of the error is diffused, 2/8 is lost — gives the soft,
// midtone-preserving look of early Mac bitmap graphics).
function atkinsonDither(pixels: Uint8ClampedArray, w: number, h: number) {
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const old = pixels[i];
      const next = old < 128 ? 0 : 255;
      pixels[i] = next;
      pixels[i + 1] = next;
      pixels[i + 2] = next;
      const err = (old - next) >> 3;
      const offsets: Array<[number, number]> = [
        [1, 0],
        [2, 0],
        [-1, 1],
        [0, 1],
        [1, 1],
        [0, 2],
      ];
      for (const [dx, dy] of offsets) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || nx >= w || ny < 0 || ny >= h) continue;
        const j = (ny * w + nx) * 4;
        const v = pixels[j] + err;
        pixels[j] = v < 0 ? 0 : v > 255 ? 255 : v;
      }
    }
  }
}

// Session-scope memo so revisits to the same view don't re-dither.
const cache = new Map<string, string>();
const CACHE_MAX = 300;

function setCache(key: string, dataUrl: string) {
  if (cache.has(key)) cache.delete(key);
  cache.set(key, dataUrl);
  while (cache.size > CACHE_MAX) {
    const oldest = cache.keys().next().value;
    if (oldest === undefined) break;
    cache.delete(oldest);
  }
}

export function DitheredImage({
  src,
  alt,
  className,
  resolution = 320,
}: Props) {
  const cacheKey = `${src}@${resolution}`;
  const [dataUrl, setDataUrl] = useState<string | null>(
    () => cache.get(cacheKey) ?? null
  );

  useEffect(() => {
    const hit = cache.get(cacheKey);
    if (hit) {
      setDataUrl(hit);
      return;
    }
    setDataUrl(null);
    let cancelled = false;
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      if (cancelled) return;
      const scale = Math.min(
        1,
        resolution / Math.max(img.width || 1, img.height || 1)
      );
      const w = Math.max(1, Math.floor(img.width * scale));
      const h = Math.max(1, Math.floor(img.height * scale));
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) return;
      ctx.drawImage(img, 0, 0, w, h);
      const data = ctx.getImageData(0, 0, w, h);
      const px = data.data;
      for (let i = 0; i < px.length; i += 4) {
        // Rec. 601 luminance — slight bias to green, matches CRT-era perception.
        const lum = 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
        px[i] = px[i + 1] = px[i + 2] = lum;
      }
      atkinsonDither(px, w, h);
      ctx.putImageData(data, 0, 0);
      const url = canvas.toDataURL("image/png");
      if (cancelled) return;
      setCache(cacheKey, url);
      setDataUrl(url);
    };
    img.onerror = () => {
      // Leave dataUrl null; parent shows whatever placeholder it wants.
    };
    img.src = src;
    return () => {
      cancelled = true;
    };
  }, [src, resolution, cacheKey]);

  if (!dataUrl) {
    return (
      <div
        className={className}
        aria-label={alt}
        role="img"
        style={{ background: "transparent" }}
      />
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={dataUrl}
      alt={alt}
      className={className}
      style={{ imageRendering: "pixelated" }}
    />
  );
}
