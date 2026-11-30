type Props = {
  src: string;
  alt: string;
  className?: string;
  // Dither resolution (max edge, px). Smaller = chunkier dots. 320 suits the
  // ~160px album thumbs; the right-player cover passes ~480.
  resolution?: number;
};

// Album cover as a 1-bit Atkinson-dithered image. The dithering happens
// server-side (see lib/dither); this just points an <img> at the PNG.
export function DitheredImage({ src, alt, className, resolution = 320 }: Props) {
  const sep = src.includes("?") ? "&" : "?";
  const url = `${src}${sep}dither=${resolution}`;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={url}
      alt={alt}
      className={className}
      loading="lazy"
      decoding="async"
      style={{ imageRendering: "pixelated" }}
    />
  );
}
