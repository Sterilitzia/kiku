"use client";

import { usePlayer } from "@/lib/player-context";
import type { Song } from "@/lib/types";

function fmt(t: number | null) {
  if (!t || !isFinite(t)) return "—";
  const m = Math.floor(t / 60);
  const s = Math.floor(t % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

export function SongList({ songs }: { songs: Song[] }) {
  const { play, current, isPlaying } = usePlayer();

  if (songs.length === 0) {
    return (
      <div className="px-8 py-16 text-fg-dim text-sm">
        no tracks yet. press <span className="text-accent">+ add track</span> in
        the sidebar.
      </div>
    );
  }

  return (
    <div className="px-8 pb-12">
      <div className="grid grid-cols-[2rem_1fr_1fr_1fr_4rem] gap-4 px-3 py-2 text-[10px] uppercase tracking-[0.2em] text-fg-dim border-b border-border">
        <span>#</span>
        <span>title</span>
        <span>artist</span>
        <span>album</span>
        <span className="text-right">time</span>
      </div>
      <ul>
        {songs.map((s, i) => {
          const active = current?.id === s.id;
          return (
            <li
              key={s.id}
              onDoubleClick={() => play(s, songs)}
              onClick={() => play(s, songs)}
              className={`grid grid-cols-[2rem_1fr_1fr_1fr_4rem] gap-4 px-3 py-2 cursor-pointer items-center text-sm transition-colors ${
                active
                  ? "text-fg bg-surface"
                  : "text-fg-muted hover:text-fg hover:bg-surface/60"
              }`}
            >
              <span className="text-fg-dim text-xs">
                {active && isPlaying ? (
                  <span className="text-accent">▶</span>
                ) : (
                  String(i + 1).padStart(2, "0")
                )}
              </span>
              <span className="truncate">{s.title}</span>
              <span className="truncate text-fg-muted">{s.artist ?? "—"}</span>
              <span className="truncate text-fg-muted">{s.album ?? "—"}</span>
              <span className="text-right text-fg-dim text-xs">
                {fmt(s.duration)}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
