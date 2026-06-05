"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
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
      <div className="grid grid-cols-[2rem_1fr_1fr_1fr_4rem_2rem] gap-4 px-3 py-2 text-[10px] uppercase tracking-[0.2em] text-fg-dim border-b border-border">
        <span>#</span>
        <span>title</span>
        <span>artist</span>
        <span>album</span>
        <span className="text-right">time</span>
        <span></span>
      </div>
      <ul>
        {songs.map((s, i) => {
          const active = current?.id === s.id;
          return (
            <Row
              key={s.id}
              index={i}
              song={s}
              active={active}
              isPlaying={isPlaying && active}
              onPlay={() => play(s, songs)}
            />
          );
        })}
      </ul>
    </div>
  );
}

function Row({
  index,
  song,
  active,
  isPlaying,
  onPlay,
}: {
  index: number;
  song: Song;
  active: boolean;
  isPlaying: boolean;
  onPlay: () => void;
}) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!confirming) return;
    const t = setTimeout(() => setConfirming(false), 3000);
    return () => clearTimeout(t);
  }, [confirming]);

  async function onDelete(e: React.MouseEvent) {
    e.stopPropagation();
    if (!confirming) {
      setConfirming(true);
      return;
    }
    setDeleting(true);
    try {
      const res = await fetch(`/api/songs/${song.id}`, { method: "DELETE" });
      if (!res.ok && res.status !== 204) throw new Error(await res.text());
      router.refresh();
    } catch {
      setDeleting(false);
      setConfirming(false);
    }
  }

  return (
    <li
      onClick={onPlay}
      className={`group grid grid-cols-[2rem_1fr_1fr_1fr_4rem_2rem] gap-4 px-3 py-2 cursor-pointer items-center text-sm transition-colors ${
        active
          ? "text-fg bg-surface"
          : "text-fg-muted hover:text-fg hover:bg-surface/60"
      }`}
    >
      <span className="text-fg-dim text-xs">
        {isPlaying ? (
          <span className="text-accent">▶</span>
        ) : (
          String(index + 1).padStart(2, "0")
        )}
      </span>
      <span className="truncate">{song.title}</span>
      <span className="truncate text-fg-muted">{song.artist ?? "—"}</span>
      <span className="truncate text-fg-muted">{song.album ?? "—"}</span>
      <span className="text-right text-fg-dim text-xs">
        {fmt(song.duration)}
      </span>
      <button
        onClick={onDelete}
        disabled={deleting}
        className={`text-right text-[10px] transition-opacity ${
          confirming
            ? "opacity-100 text-accent"
            : "opacity-0 group-hover:opacity-100 text-fg-dim hover:text-fg"
        } ${deleting ? "opacity-40 pointer-events-none" : ""}`}
        aria-label={confirming ? "confirm delete" : "delete"}
      >
        {confirming ? "delete?" : "×"}
      </button>
    </li>
  );
}
