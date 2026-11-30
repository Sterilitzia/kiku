"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { usePlayer } from "@/lib/player-context";
import type { Draft, Song } from "@/lib/types";
import { AddToPlaylistModal } from "./AddToPlaylistModal";

function fmt(t: number | null) {
  if (!t || !isFinite(t)) return "—";
  const m = Math.floor(t / 60);
  const s = Math.floor(t % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

type SongListProps = {
  songs: Song[];
  editMode?: boolean;
  drafts?: Map<string, Draft>;
  onDraftChange?: (id: string, field: keyof Draft, value: string) => void;
  focusedIdx?: number;
  removeFromPlaylistId?: string;
  selectedIds?: Set<string>;
  onSelectClick?: (
    index: number,
    songId: string,
    e: React.MouseEvent
  ) => void;
};

export function SongList({
  songs,
  editMode = false,
  drafts,
  onDraftChange,
  focusedIdx = -1,
  removeFromPlaylistId,
  selectedIds,
  onSelectClick,
}: SongListProps) {
  const { play, current, isPlaying } = usePlayer();

  if (songs.length === 0) {
    return (
      <div className="px-8 py-16 text-fg-dim text-sm">
        no tracks yet. press <span className="text-accent">+ add track</span> in
        the sidebar.
      </div>
    );
  }

  const grid =
    "grid grid-cols-[2rem_1fr_1fr_1fr_4rem_6.5rem] gap-4 px-3 py-2 items-center";

  return (
    <div className="px-8 pb-12">
      <div
        className={`${grid} text-[10px] uppercase tracking-[0.2em] text-fg-dim border-b border-border`}
      >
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
              editMode={editMode}
              draft={drafts?.get(s.id)}
              onDraftChange={onDraftChange}
              focused={i === focusedIdx}
              removeFromPlaylistId={removeFromPlaylistId}
              selected={selectedIds?.has(s.id) ?? false}
              onSelectClick={onSelectClick}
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
  editMode,
  draft,
  onDraftChange,
  focused,
  removeFromPlaylistId,
  selected,
  onSelectClick,
}: {
  index: number;
  song: Song;
  active: boolean;
  isPlaying: boolean;
  onPlay: () => void;
  editMode: boolean;
  draft?: Draft;
  onDraftChange?: (id: string, field: keyof Draft, value: string) => void;
  focused: boolean;
  removeFromPlaylistId?: string;
  selected: boolean;
  onSelectClick?: (
    index: number,
    songId: string,
    e: React.MouseEvent
  ) => void;
}) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [addOpen, setAddOpen] = useState(false);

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
      const endpoint = removeFromPlaylistId
        ? `/api/playlists/${removeFromPlaylistId}/songs/${song.id}`
        : `/api/songs/${song.id}`;
      const res = await fetch(endpoint, { method: "DELETE" });
      if (!res.ok && res.status !== 204) throw new Error(await res.text());
      router.refresh();
    } catch {
      setDeleting(false);
      setConfirming(false);
    }
  }

  // Arrow ↑/↓ move focus to the same field in the row above/below.
  function handleInputKey(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    const el = e.currentTarget;
    const id = el.dataset.editId;
    if (!id) return;
    const [rowStr, field] = id.split("-");
    const row = parseInt(rowStr, 10);
    if (isNaN(row)) return;
    const target = e.key === "ArrowDown" ? row + 1 : row - 1;
    const next = document.querySelector(
      `[data-edit-id="${target}-${field}"]`
    ) as HTMLInputElement | null;
    if (next) {
      e.preventDefault();
      next.focus();
      next.select();
    }
  }

  const grid =
    "grid grid-cols-[2rem_1fr_1fr_1fr_4rem_6.5rem] gap-4 px-3 py-2 items-center";

  if (editMode) {
    const d =
      draft ?? {
        title: song.title,
        artist: song.artist ?? "",
        album: song.album ?? "",
      };
    const inputBase =
      "w-full bg-base border px-2 py-1 text-sm text-fg outline-none focus:border-accent";
    const changedBorder = (changed: boolean) =>
      changed ? "border-accent" : "border-border";
    return (
      <li
        data-row-idx={index}
        className={`group ${grid} text-sm bg-surface/40`}
      >
        <span className="text-fg-dim text-xs">
          {String(index + 1).padStart(2, "0")}
        </span>
        <input
          value={d.title}
          onChange={(e) => onDraftChange?.(song.id, "title", e.target.value)}
          onKeyDown={handleInputKey}
          className={`${inputBase} ${changedBorder(d.title !== song.title)}`}
          placeholder="title"
          data-edit-id={`${index}-title`}
          aria-label="title"
        />
        <input
          value={d.artist}
          onChange={(e) => onDraftChange?.(song.id, "artist", e.target.value)}
          onKeyDown={handleInputKey}
          className={`${inputBase} ${changedBorder(d.artist !== (song.artist ?? ""))}`}
          placeholder="artist"
          data-edit-id={`${index}-artist`}
          aria-label="artist"
        />
        <input
          value={d.album}
          onChange={(e) => onDraftChange?.(song.id, "album", e.target.value)}
          onKeyDown={handleInputKey}
          className={`${inputBase} ${changedBorder(d.album !== (song.album ?? ""))}`}
          placeholder="album"
          data-edit-id={`${index}-album`}
          aria-label="album"
        />
        <span className="text-right text-fg-dim text-xs">
          {fmt(song.duration)}
        </span>
        <span className="flex items-center justify-end gap-2">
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

  const activeText = active
    ? `text-[#ff6b6b] ${isPlaying ? "animate-pulse" : ""}`
    : "text-fg-muted group-hover:text-fg";

  return (
    <>
      <li
        data-row-idx={index}
        onClick={(e) => {
          // Cmd/Ctrl/Shift click → selection. Plain clicks fall through so
          // the play button and other inner buttons keep working unchanged.
          if (e.metaKey || e.ctrlKey || e.shiftKey) {
            e.preventDefault();
            onSelectClick?.(index, song.id, e);
          }
        }}
        data-selected={selected || undefined}
        className={`group ${grid} text-sm border-l-2 ${
          selected
            ? "border-fg bg-surface-2"
            : focused
              ? "border-accent bg-surface/80"
              : active
                ? "border-transparent bg-surface"
                : "border-transparent hover:bg-surface/60"
        }`}
      >
        <span className="relative inline-flex items-center justify-start h-4">
          {selected ? (
            <span className="text-fg text-xs leading-none">✓</span>
          ) : active ? (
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
              <button
                onClick={onPlay}
                className="absolute inset-0 inline-flex items-center text-[#ff6b6b] text-xs leading-none opacity-0 group-hover:opacity-100 transition-opacity duration-150"
                aria-label={`play ${song.title}`}
              >
                ▶
              </button>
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
        <span className="flex items-center justify-end gap-2">
          <LikeButton song={song} />
          {!removeFromPlaylistId && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                setAddOpen(true);
              }}
              className="opacity-0 group-hover:opacity-100 text-fg-dim hover:text-fg text-xl leading-none px-1 transition-opacity"
              aria-label="add to playlist or queue"
              title="add to playlist / queue"
            >
              +
            </button>
          )}
          <button
            onClick={onDelete}
            disabled={deleting}
            className={`transition-opacity leading-none px-1 ${
              confirming
                ? "opacity-100 text-accent text-[10px]"
                : "opacity-0 group-hover:opacity-100 text-fg-dim hover:text-fg text-xl"
            } ${deleting ? "opacity-40 pointer-events-none" : ""}`}
            aria-label={
              confirming
                ? "confirm"
                : removeFromPlaylistId
                  ? "remove from playlist"
                  : "delete"
            }
            title={
              removeFromPlaylistId
                ? "remove from playlist"
                : "delete from library"
            }
          >
            {confirming
              ? removeFromPlaylistId
                ? "remove?"
                : "delete?"
              : "×"}
          </button>
        </span>
      </li>
      {addOpen && (
        <AddToPlaylistModal
          songIds={[song.id]}
          songs={[song]}
          onClose={() => setAddOpen(false)}
        />
      )}
    </>
  );
}

function LikeButton({ song }: { song: Song }) {
  const router = useRouter();
  const [liked, setLiked] = useState(!!song.liked_at);
  const [busy, setBusy] = useState(false);

  // Sync local state if the underlying song prop changes (e.g. after refresh).
  // Done during render, per React's "adjusting state when a prop changes".
  const [syncedLikedAt, setSyncedLikedAt] = useState(song.liked_at);
  if (song.liked_at !== syncedLikedAt) {
    setSyncedLikedAt(song.liked_at);
    setLiked(!!song.liked_at);
  }

  async function toggle(e: React.MouseEvent) {
    e.stopPropagation();
    if (busy) return;
    const next = !liked;
    setLiked(next);
    setBusy(true);
    try {
      const res = await fetch(`/api/songs/${song.id}/like`, {
        method: next ? "POST" : "DELETE",
      });
      if (!res.ok && res.status !== 204) throw new Error();
      router.refresh();
    } catch {
      setLiked(!next);
    } finally {
      setBusy(false);
    }
  }

  return (
    <button
      onClick={toggle}
      disabled={busy}
      className={`leading-none px-1 transition-opacity ${
        liked
          ? "opacity-100 text-accent"
          : "opacity-0 group-hover:opacity-100 text-fg-dim hover:text-fg"
      }`}
      aria-label={liked ? "unlike" : "like"}
      aria-pressed={liked}
      title={liked ? "unlike" : "like"}
    >
      <svg
        viewBox="0 0 24 24"
        width="14"
        height="14"
        fill={liked ? "currentColor" : "none"}
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
      </svg>
    </button>
  );
}
