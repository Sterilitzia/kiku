"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { Playlist } from "@/lib/types";

export function AddToPlaylistModal({
  songIds,
  onClose,
}: {
  songIds: string[];
  onClose: () => void;
}) {
  const router = useRouter();
  const [playlists, setPlaylists] = useState<Playlist[] | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    let aborted = false;
    fetch("/api/playlists")
      .then((r) => (r.ok ? r.json() : []))
      .then((d) => {
        if (!aborted) setPlaylists(d as Playlist[]);
      })
      .catch(() => {
        if (!aborted) setPlaylists([]);
      });
    return () => {
      aborted = true;
    };
  }, []);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  async function add(playlistId: string) {
    if (songIds.length === 0) {
      setErr("no songs to add");
      return;
    }
    setBusyId(playlistId);
    setErr(null);
    try {
      const res = await fetch(`/api/playlists/${playlistId}/songs`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ songIds }),
      });
      if (!res.ok) throw new Error(await res.text());
      router.refresh();
      onClose();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "add failed");
      setBusyId(null);
    }
  }

  return (
    <div
      className="fixed inset-0 bg-black/70 backdrop-blur-sm grid place-items-center z-50"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-base border border-border w-[420px] max-w-[90vw] p-6"
      >
        <div className="text-[10px] uppercase tracking-[0.2em] text-fg-dim">
          add{" "}
          {songIds.length === 1
            ? "track"
            : `${songIds.length} tracks`}{" "}
          to playlist
        </div>
        {playlists === null ? (
          <div className="mt-4 text-xs text-fg-dim">loading…</div>
        ) : playlists.length === 0 ? (
          <div className="mt-4 text-xs text-fg-dim">
            no playlists yet. create one from{" "}
            <span className="text-fg">/playlists</span>.
          </div>
        ) : (
          <ul className="mt-4 max-h-72 overflow-y-auto">
            {playlists.map((p) => (
              <li key={p.id}>
                <button
                  onClick={() => add(p.id)}
                  disabled={busyId !== null}
                  className="w-full text-left px-2 py-2 text-sm text-fg-muted hover:text-fg hover:bg-surface flex items-center justify-between disabled:opacity-40"
                >
                  <span className="truncate">{p.name}</span>
                  <span className="text-[10px] text-fg-dim ml-3">
                    {busyId === p.id ? "…" : p.song_count}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {err && <div className="mt-3 text-xs text-accent">{err}</div>}
        <div className="mt-5 flex justify-end gap-3 text-xs">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1 text-fg-muted hover:text-fg"
          >
            close
          </button>
        </div>
      </div>
    </div>
  );
}
