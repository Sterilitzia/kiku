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
      <div className="grid grid-cols-[2rem_1fr_1fr_1fr_4rem_4rem] gap-4 px-3 py-2 text-[10px] uppercase tracking-[0.2em] text-fg-dim border-b border-border">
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
  const [editing, setEditing] = useState(false);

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

  if (editing) {
    return (
      <EditRow
        song={song}
        index={index}
        onCancel={() => setEditing(false)}
        onSaved={() => {
          setEditing(false);
          router.refresh();
        }}
      />
    );
  }

  const activeText = active
    ? `text-[#ff6b6b] ${isPlaying ? "animate-pulse" : ""}`
    : "text-fg-muted group-hover:text-fg";

  return (
    <li
      onClick={onPlay}
      className={`group grid grid-cols-[2rem_1fr_1fr_1fr_4rem_4rem] gap-4 px-3 py-2 cursor-pointer items-center text-sm transition-colors ${
        active ? "bg-surface" : "hover:bg-surface/60"
      }`}
    >
      <span className="relative inline-flex items-center justify-start h-4">
        {active ? (
          <span
            className={`text-[#ff6b6b] text-xs leading-none ${
              isPlaying ? "animate-pulse" : ""
            }`}
          >
            {isPlaying ? "▶" : "⏸"}
          </span>
        ) : (
          <>
            <span className="text-fg-dim text-xs leading-none transition-opacity duration-150 group-hover:opacity-0">
              {String(index + 1).padStart(2, "0")}
            </span>
            <span className="absolute inset-0 inline-flex items-center text-[#ff6b6b] text-xs leading-none opacity-0 group-hover:opacity-100 transition-opacity duration-150">
              ▶
            </span>
          </>
        )}
      </span>
      <span className={`truncate ${activeText}`}>{song.title}</span>
      <span
        className={`truncate ${
          active
            ? `text-[#ff6b6b]/80 ${isPlaying ? "animate-pulse" : ""}`
            : "text-fg-muted"
        }`}
      >
        {song.artist ?? "—"}
      </span>
      <span
        className={`truncate ${
          active
            ? `text-[#ff6b6b]/80 ${isPlaying ? "animate-pulse" : ""}`
            : "text-fg-muted"
        }`}
      >
        {song.album ?? "—"}
      </span>
      <span
        className={`text-right text-xs ${
          active ? "text-[#ff6b6b]/70" : "text-fg-dim"
        }`}
      >
        {fmt(song.duration)}
      </span>
      <span className="flex items-center justify-end gap-2 text-[10px]">
        <button
          onClick={(e) => {
            e.stopPropagation();
            setEditing(true);
          }}
          className="opacity-0 group-hover:opacity-100 text-fg-dim hover:text-fg transition-opacity"
          aria-label="edit"
        >
          edit
        </button>
        <button
          onClick={onDelete}
          disabled={deleting}
          className={`transition-opacity leading-none px-1 ${
            confirming
              ? "opacity-100 text-accent text-[10px]"
              : "opacity-0 group-hover:opacity-100 text-fg-dim hover:text-fg text-xl"
          } ${deleting ? "opacity-40 pointer-events-none" : ""}`}
          aria-label={confirming ? "confirm delete" : "delete"}
        >
          {confirming ? "delete?" : "×"}
        </button>
      </span>
    </li>
  );
}

function EditRow({
  song,
  index,
  onCancel,
  onSaved,
}: {
  song: Song;
  index: number;
  onCancel: () => void;
  onSaved: () => void;
}) {
  const [title, setTitle] = useState(song.title);
  const [artist, setArtist] = useState(song.artist ?? "");
  const [album, setAlbum] = useState(song.album ?? "");
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function save() {
    const t = title.trim();
    if (!t) {
      setErr("title cannot be empty");
      return;
    }
    setSaving(true);
    setErr(null);
    try {
      const res = await fetch(`/api/songs/${song.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ title: t, artist, album }),
      });
      if (!res.ok) throw new Error(await res.text());
      onSaved();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "save failed");
      setSaving(false);
    }
  }

  function onKey(e: React.KeyboardEvent) {
    if (e.key === "Enter") {
      e.preventDefault();
      save();
    } else if (e.key === "Escape") {
      e.preventDefault();
      onCancel();
    }
  }

  const inputClass =
    "w-full bg-base border border-border px-2 py-1 text-sm text-fg outline-none focus:border-accent";

  return (
    <li className="grid grid-cols-[2rem_1fr_1fr_1fr_4rem_4rem] gap-4 px-3 py-2 items-center text-sm bg-surface">
      <span className="text-fg-dim text-xs">
        {String(index + 1).padStart(2, "0")}
      </span>
      <input
        autoFocus
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        onKeyDown={onKey}
        className={inputClass}
        placeholder="title"
        aria-label="title"
      />
      <input
        value={artist}
        onChange={(e) => setArtist(e.target.value)}
        onKeyDown={onKey}
        className={inputClass}
        placeholder="artist"
        aria-label="artist"
      />
      <input
        value={album}
        onChange={(e) => setAlbum(e.target.value)}
        onKeyDown={onKey}
        className={inputClass}
        placeholder="album"
        aria-label="album"
      />
      <button
        onClick={save}
        disabled={saving}
        className="text-right text-[10px] text-accent disabled:opacity-40"
      >
        {saving ? "…" : "save"}
      </button>
      <button
        onClick={onCancel}
        className="text-right text-[10px] text-fg-dim hover:text-fg"
      >
        cancel
      </button>
      {err && (
        <span className="col-span-6 text-[10px] text-accent">{err}</span>
      )}
    </li>
  );
}
