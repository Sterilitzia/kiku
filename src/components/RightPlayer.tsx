"use client";

import { usePlayer, usePlaybackTime } from "@/lib/player-context";
import { Waveform } from "./Waveform";
import { Lyrics } from "./Lyrics";
import { QueuePanel } from "./QueuePanel";
import { DitheredImage } from "./DitheredImage";

function fmt(t: number) {
  if (!isFinite(t)) return "0:00";
  const m = Math.floor(t / 60);
  const s = Math.floor(t % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

function Scrubber() {
  const { current, duration, seek } = usePlayer();
  const currentTime = usePlaybackTime();
  return (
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
  );
}

export function RightPlayer() {
  const {
    current,
    isPlaying,
    volume,
    loopMode,
    shuffle,
    loadError,
    toggle,
    next,
    prev,
    setVol,
    cycleLoop,
    toggleShuffle,
    retry,
  } = usePlayer();


  return (
    <aside className="flex flex-col h-full p-6 min-w-0 overflow-x-hidden overflow-y-auto [contain:strict] [&>*]:shrink-0">
      <div className="aspect-square w-full bg-surface border border-border overflow-hidden relative">
        {current?.cover_url ? (
          <DitheredImage
            src={current.cover_url}
            alt={current.album ?? "cover"}
            className="absolute inset-0 w-full h-full object-cover"
            resolution={480}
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

      <Scrubber />

      <div className="mt-6 flex items-center justify-center gap-5">
        <button
          onClick={toggleShuffle}
          className={`transition-colors ${
            shuffle ? "text-accent" : "text-fg-muted hover:text-fg"
          }`}
          aria-label="toggle shuffle"
          aria-pressed={shuffle}
        >
          <ShuffleIcon className="w-4 h-4" />
        </button>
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
        <button
          onClick={cycleLoop}
          className={`transition-colors inline-flex items-start ${
            loopMode !== "off" ? "text-accent" : "text-fg-muted hover:text-fg"
          }`}
          aria-label={`cycle loop, currently ${loopMode}`}
        >
          <LoopIcon className="w-4 h-4" />
          {loopMode === "one" && (
            <span className="text-[9px] leading-none ml-px -mt-0.5 font-bold">
              1
            </span>
          )}
        </button>
      </div>

      {loadError && (
        <div className="mt-4 border border-accent px-3 py-2">
          <div className="text-[10px] text-accent leading-relaxed">
            {loadError}
          </div>
          <button
            onClick={retry}
            className="mt-2 text-[10px] uppercase tracking-[0.2em] text-accent border border-accent px-3 py-1 hover:bg-accent hover:text-base transition-colors"
          >
            retry
          </button>
        </div>
      )}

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

      <Lyrics />

      <QueuePanel />

      <div className="mt-auto pt-6 border-t border-border text-[10px] text-fg-dim">
        <div>listen.</div>
      </div>
    </aside>
  );
}

function ShuffleIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <polyline points="16 3 21 3 21 8" />
      <line x1="4" y1="20" x2="21" y2="3" />
      <polyline points="21 16 21 21 16 21" />
      <line x1="15" y1="15" x2="21" y2="21" />
      <line x1="4" y1="4" x2="9" y2="9" />
    </svg>
  );
}

function LoopIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <polyline points="17 1 21 5 17 9" />
      <path d="M3 11V9a4 4 0 0 1 4-4h14" />
      <polyline points="7 23 3 19 7 15" />
      <path d="M21 13v2a4 4 0 0 1-4 4H3" />
    </svg>
  );
}
