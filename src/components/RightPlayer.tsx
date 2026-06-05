"use client";

import { usePlayer } from "@/lib/player-context";
import { Waveform } from "./Waveform";

function fmt(t: number) {
  if (!isFinite(t)) return "0:00";
  const m = Math.floor(t / 60);
  const s = Math.floor(t % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

export function RightPlayer() {
  const { current, isPlaying, currentTime, duration, volume, toggle, next, prev, seek, setVol } =
    usePlayer();

  return (
    <aside className="flex flex-col h-full p-6">
      <div className="aspect-square w-full bg-surface border border-border overflow-hidden relative">
        {current?.cover_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={current.cover_url}
            alt={current.album ?? "cover"}
            className="absolute inset-0 w-full h-full object-cover"
          />
        ) : (
          <div className="absolute inset-0 grid place-items-center text-fg-dim text-xs">
            no cover
          </div>
        )}
      </div>

      <div className="mt-5 min-h-[3.5rem]">
        <div className="text-fg text-base truncate">
          {current?.title ?? "—"}
        </div>
        <div className="text-fg-muted text-xs truncate mt-1">
          {current?.artist ?? "nothing playing"}
        </div>
      </div>

      <div className="mt-4">
        <input
          type="range"
          min={0}
          max={duration || 0}
          step={0.1}
          value={currentTime}
          onChange={(e) => seek(parseFloat(e.target.value))}
          className="w-full"
          disabled={!current}
        />
        <div className="flex justify-between text-[10px] text-fg-dim mt-1">
          <span>{fmt(currentTime)}</span>
          <span>{fmt(duration)}</span>
        </div>
      </div>

      <div className="mt-6 flex items-center justify-center gap-6">
        <button
          onClick={prev}
          className="text-fg-muted hover:text-fg disabled:opacity-30"
          disabled={!current}
          aria-label="previous"
        >
          ⏮
        </button>
        <button
          onClick={toggle}
          className="w-12 h-12 grid place-items-center border border-border hover:border-accent hover:text-accent text-fg disabled:opacity-30 text-lg"
          disabled={!current}
          aria-label={isPlaying ? "pause" : "play"}
        >
          {isPlaying ? "⏸" : "▶"}
        </button>
        <button
          onClick={next}
          className="text-fg-muted hover:text-fg disabled:opacity-30"
          disabled={!current}
          aria-label="next"
        >
          ⏭
        </button>
      </div>

      <div className="mt-8 flex items-center gap-3">
        <span className="text-[10px] text-fg-dim w-8">vol</span>
        <input
          type="range"
          min={0}
          max={1}
          step={0.01}
          value={volume}
          onChange={(e) => setVol(parseFloat(e.target.value))}
          className="flex-1"
        />
        <span className="text-[10px] text-fg-dim w-8 text-right">
          {Math.round(volume * 100)}
        </span>
      </div>

      <Waveform />

      <div className="mt-auto pt-6 border-t border-border text-[10px] text-fg-dim">
        <div>listen.</div>
      </div>
    </aside>
  );
}
