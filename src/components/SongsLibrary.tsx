"use client";

import { useMemo, useState } from "react";
import { SongList } from "./SongRow";
import type { Song } from "@/lib/types";

export function SongsLibrary({ songs }: { songs: Song[] }) {
  const [q, setQ] = useState("");

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();
    if (!term) return songs;
    return songs.filter((s) => {
      const hay = [s.title, s.artist ?? "", s.album ?? ""]
        .join(" ")
        .toLowerCase();
      return hay.includes(term);
    });
  }, [songs, q]);

  return (
    <>
      <div className="px-8 mt-6 flex items-center gap-3">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="search title, artist, album…"
          className="flex-1 bg-surface border border-border px-3 py-2 text-sm text-fg outline-none focus:border-accent placeholder:text-fg-dim"
          aria-label="search songs"
        />
        {q && (
          <button
            onClick={() => setQ("")}
            className="text-fg-dim hover:text-fg text-xs"
          >
            clear
          </button>
        )}
      </div>
      {q && (
        <div className="px-8 mt-2 text-[10px] text-fg-dim uppercase tracking-[0.2em]">
          {filtered.length} {filtered.length === 1 ? "result" : "results"}
        </div>
      )}
      <SongList songs={filtered} />
    </>
  );
}
