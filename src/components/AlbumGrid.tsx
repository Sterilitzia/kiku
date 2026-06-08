"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { Album } from "@/lib/types";

export function AlbumGrid({ albums }: { albums: Album[] }) {
  if (albums.length === 0) {
    return (
      <div className="text-fg-dim text-sm py-12">
        no albums yet. tracks with id3 album tags will group here.
      </div>
    );
  }
  return (
    <ul className="grid grid-cols-[repeat(auto-fill,minmax(160px,1fr))] gap-6">
      {albums.map((a) => (
        <AlbumCard key={a.name} album={a} />
      ))}
    </ul>
  );
}

function AlbumCard({ album }: { album: Album }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(album.name);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function save() {
    const trimmed = name.trim();
    if (!trimmed) {
      setErr("name cannot be empty");
      return;
    }
    if (trimmed === album.name) {
      setEditing(false);
      return;
    }
    setSaving(true);
    setErr(null);
    try {
      const res = await fetch("/api/library/rename-album", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ from: album.name, to: trimmed }),
      });
      if (!res.ok) throw new Error(await res.text());
      setEditing(false);
      router.refresh();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "rename failed");
    } finally {
      setSaving(false);
    }
  }

  // Edit mode — replaces the card view; no navigation here.
  if (editing) {
    return (
      <li className="group">
        <div className="aspect-square bg-surface border border-border grid place-items-center text-fg-dim text-xs overflow-hidden">
          {album.cover_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={album.cover_url}
              alt={album.name}
              className="w-full h-full object-cover"
            />
          ) : (
            "—"
          )}
        </div>
        <input
          autoFocus
          value={name}
          onChange={(e) => setName(e.target.value)}
          onBlur={save}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              save();
            } else if (e.key === "Escape") {
              e.preventDefault();
              setName(album.name);
              setEditing(false);
              setErr(null);
            }
          }}
          disabled={saving}
          className="mt-3 w-full bg-surface border border-accent px-2 py-1 text-sm text-fg outline-none"
          aria-label="rename album"
        />
        <div className="text-xs text-fg-muted truncate">
          {album.artist ?? "—"} · {album.song_count}
        </div>
        {err && <div className="text-[10px] text-accent mt-1">{err}</div>}
      </li>
    );
  }

  return (
    <li className="group relative">
      <Link
        href={`/albums/${encodeURIComponent(album.name)}`}
        className="block transition-transform duration-200 ease-out group-hover:-translate-y-1.5 group-hover:scale-[1.03] will-change-transform"
      >
        <div className="aspect-square bg-surface border border-border group-hover:border-accent transition-colors overflow-hidden grid place-items-center text-fg-dim text-xs">
          {album.cover_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={album.cover_url}
              alt={album.name}
              className="w-full h-full object-cover"
            />
          ) : (
            "—"
          )}
        </div>
        <div className="mt-3 text-sm text-fg truncate group-hover:text-accent transition-colors">
          {album.name}
        </div>
        <div className="text-xs text-fg-muted truncate">
          {album.artist ?? "—"} · {album.song_count}
        </div>
      </Link>
      <button
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setEditing(true);
        }}
        className="absolute top-2 right-2 px-2 py-1 text-[10px] uppercase tracking-[0.15em] bg-base/85 backdrop-blur-sm border border-border text-fg-dim hover:text-fg hover:border-accent opacity-0 group-hover:opacity-100 transition-opacity"
        aria-label={`rename ${album.name}`}
      >
        rename
      </button>
    </li>
  );
}
