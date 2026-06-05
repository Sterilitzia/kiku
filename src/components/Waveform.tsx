"use client";

import { useEffect, useRef } from "react";
import { usePlayer } from "@/lib/player-context";

const CHARS = "▁▂▃▄▅▆▇█";
const N = 32;
const REST = "▁".repeat(N);

export function Waveform() {
  const { isPlaying, current, analyserRef } = usePlayer();
  const ref = useRef<HTMLSpanElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const startedAt = useRef<number>(0);

  useEffect(() => {
    if (ref.current) ref.current.textContent = REST;
    startedAt.current = performance.now();
  }, [current?.id]);

  useEffect(() => {
    const stop = () => {
      if (rafRef.current != null) cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    };
    if (!isPlaying || !current) {
      stop();
      if (ref.current) ref.current.textContent = REST;
      return stop;
    }
    const loop = () => {
      const analyser = analyserRef.current;
      let s = "";
      if (analyser) {
        // Real audio analysis path
        const data = new Uint8Array(analyser.frequencyBinCount);
        analyser.getByteFrequencyData(data);
        for (let i = 0; i < N; i++) {
          // Skip DC bin; use bins[1..N] for the most musical range.
          const v = (data[i + 1] ?? 0) / 255;
          const idx = Math.max(
            0,
            Math.min(CHARS.length - 1, Math.floor(v * CHARS.length))
          );
          s += CHARS[idx];
        }
      } else {
        // Synthetic fallback (no analyser available, e.g. CORS not set)
        const t = (performance.now() - startedAt.current) / 1000;
        for (let i = 0; i < N; i++) {
          const phase = i * 0.42;
          const a = (Math.sin(t * 4.7 + phase) + 1) / 2;
          const b = (Math.sin(t * 11.3 + phase * 1.7) + 1) / 2;
          const c = (Math.sin(t * 2.1 + phase * 0.6) + 1) / 2;
          const kick = t < 0.4 ? 1 - t / 0.4 : 0;
          const v = Math.min(1, a * 0.5 + b * 0.35 + c * 0.15 + kick * 0.25);
          const idx = Math.max(
            0,
            Math.min(CHARS.length - 1, Math.floor(v * CHARS.length))
          );
          s += CHARS[idx];
        }
      }
      if (ref.current) ref.current.textContent = s;
      rafRef.current = requestAnimationFrame(loop);
    };
    rafRef.current = requestAnimationFrame(loop);
    return stop;
  }, [isPlaying, current, analyserRef]);

  return (
    <div className="mt-10 select-none">
      <div className="text-[10px] text-fg-dim mb-1.5">
        {current ? (isPlaying ? "playing" : "paused") : "idle"}
      </div>
      <span
        ref={ref}
        className={`font-mono leading-none block transition-colors tracking-[0.25em] ${
          isPlaying && current ? "text-accent" : "text-fg-dim"
        }`}
      >
        {REST}
      </span>
    </div>
  );
}
