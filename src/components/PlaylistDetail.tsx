"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { Playlist } from "@/lib/types";
import { DitheredImage } from "./DitheredImage";

export function PlaylistDetail({ playlist }: { playlist: Playlist }) {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [editingName, setEditingName] = useState(false);
  const [editingDesc, setEditingDesc] = useState(false);
  const [name, setName] = useState(playlist.name);
  const [description, setDescription] = useState(playlist.description ?? "");
  const [err, setErr] = useState<string | null>(null);

  const coverUrl = playlist.cover_key
    ? `/api/playlists/${playlist.id}/cover`
    : null;

  async function uploadCover(file: File) {
    setErr(null);
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch(`/api/playlists/${playlist.id}/cover`, {
        method: "POST",
        body: fd,
      });
      if (!res.ok) throw new Error(await res.text());
      router.refresh();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "upload failed");
    } finally {
      setUploading(false);
    }
  }

  async function savePatch(fields: { name?: string; description?: string | null }) {
    setErr(null);
    try {
      const res = await fetch(`/api/playlists/${playlist.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(fields),
      });
      if (!res.ok) throw new Error(await res.text());
      router.refresh();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "save failed");
    }
  }

  async function deletePlaylist() {
    if (!confirm(`Delete playlist "${playlist.name}"?`)) return;
    setErr(null);
    try {
      const res = await fetch(`/api/playlists/${playlist.id}`, {
        method: "DELETE",
      });
      if (!res.ok && res.status !== 204) throw new Error(await res.text());
      router.push("/playlists");
      router.refresh();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "delete failed");
    }
  }

  return (
    <div className="px-8 pt-8 pb-6 border-b border-border">
      <div className="flex gap-6 items-end">
        {/* Cover */}
        <div className="shrink-0">
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) uploadCover(f);
              e.target.value = "";
            }}
          />
          <button
            onClick={() => fileRef.current?.click()}
            disabled={uploading}
            className="w-44 aspect-square bg-surface border border-border hover:border-accent transition-colors grid place-items-center text-fg-dim text-xs relative overflow-hidden group"
            aria-label="upload cover"
            title="click to upload cover"
          >
            {coverUrl ? (
              <>
                <DitheredImage
                  src={coverUrl}
                  alt={playlist.name}
                  className="w-full h-full object-cover"
                  resolution={400}
                />
                <span className="absolute inset-0 bg-base/70 opacity-0 group-hover:opacity-100 transition-opacity grid place-items-center text-fg text-[10px] uppercase tracking-[0.2em]">
                  {uploading ? "uploading…" : "change"}
                </span>
              </>
            ) : (
              <span>{uploading ? "uploading…" : "+ cover"}</span>
            )}
          </button>
        </div>

        {/* Metadata */}
        <div className="flex-1 min-w-0">
          <div className="text-[10px] uppercase tracking-[0.3em] text-fg-dim">
            playlist
          </div>

          {editingName ? (
            <input
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              onBlur={() => {
                const v = name.trim();
                if (v && v !== playlist.name) savePatch({ name: v });
                setEditingName(false);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  (e.target as HTMLInputElement).blur();
                } else if (e.key === "Escape") {
                  e.preventDefault();
                  setName(playlist.name);
                  setEditingName(false);
                }
              }}
              className="mt-2 w-full bg-surface border border-accent text-3xl font-mono font-bold text-fg px-2 py-1 outline-none"
            />
          ) : (
            <button
              onClick={() => setEditingName(true)}
              className="mt-2 text-3xl font-mono font-bold text-fg truncate hover:text-accent transition-colors block text-left max-w-full"
              title="click to rename"
            >
              {playlist.name}
            </button>
          )}

          {editingDesc ? (
            <textarea
              autoFocus
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              onBlur={() => {
                const v = description.trim();
                const cur = playlist.description ?? "";
                if (v !== cur) savePatch({ description: v || null });
                setEditingDesc(false);
              }}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  e.preventDefault();
                  setDescription(playlist.description ?? "");
                  setEditingDesc(false);
                }
              }}
              rows={2}
              className="mt-3 w-full bg-surface border border-accent text-sm text-fg-muted px-2 py-1 outline-none resize-none font-mono"
              placeholder="description"
            />
          ) : (
            <button
              onClick={() => setEditingDesc(true)}
              className="mt-3 text-sm text-fg-muted truncate hover:text-fg transition-colors block text-left max-w-full italic"
              title="click to edit description"
            >
              {playlist.description ?? "+ add a description"}
            </button>
          )}

          <div className="mt-3 text-xs text-fg-dim flex items-center gap-3">
            <span>
              {playlist.song_count}{" "}
              {playlist.song_count === 1 ? "track" : "tracks"}
            </span>
            <button
              onClick={deletePlaylist}
              className="text-fg-dim hover:text-accent transition-colors uppercase tracking-[0.2em] text-[10px]"
            >
              delete playlist
            </button>
          </div>
          {err && <div className="mt-2 text-[10px] text-accent">{err}</div>}
        </div>
      </div>
    </div>
  );
}
