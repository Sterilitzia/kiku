"use client";

import { useState } from "react";
import Link from "next/link";
import type { Playlist } from "@/lib/types";
import { CreatePlaylistModal } from "./CreatePlaylistModal";

export function PlaylistGrid({ playlists }: { playlists: Playlist[] }) {
  const [creating, setCreating] = useState(false);
  return (
    <>
      <ul className="grid grid-cols-[repeat(auto-fill,minmax(160px,1fr))] gap-6">
        <li>
          <button
            onClick={() => setCreating(true)}
            className="block w-full text-left group"
            aria-label="new playlist"
          >
            <div className="aspect-square bg-base border border-dashed border-border grid place-items-center text-fg-dim text-2xl transition-all duration-200 ease-out group-hover:-translate-y-1.5 group-hover:scale-[1.03] group-hover:border-accent group-hover:text-accent will-change-transform">
              +
            </div>
            <div className="mt-3 text-sm text-fg-muted truncate group-hover:text-fg transition-colors">
              new playlist
            </div>
            <div className="text-xs text-fg-dim truncate">create</div>
          </button>
        </li>
        {playlists.map((p) => (
          <PlaylistCard key={p.id} playlist={p} />
        ))}
      </ul>
      {creating && <CreatePlaylistModal onClose={() => setCreating(false)} />}
    </>
  );
}

function PlaylistCard({ playlist }: { playlist: Playlist }) {
  const cover = playlist.cover_key
    ? `/api/playlists/${playlist.id}/cover`
    : null;
  return (
    <li className="group relative">
      <Link
        href={`/playlists/${playlist.id}`}
        className="block transition-transform duration-200 ease-out group-hover:-translate-y-1.5 group-hover:scale-[1.03] will-change-transform"
      >
        <div className="aspect-square bg-surface border border-border group-hover:border-accent transition-colors overflow-hidden grid place-items-center text-fg-dim text-xs">
          {cover ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={cover}
              alt={playlist.name}
              className="w-full h-full object-cover"
            />
          ) : (
            "—"
          )}
        </div>
        <div className="mt-3 text-sm text-fg truncate group-hover:text-accent transition-colors">
          {playlist.name}
        </div>
        <div className="text-xs text-fg-muted truncate">
          {playlist.description ?? `${playlist.song_count} tracks`}
        </div>
      </Link>
    </li>
  );
}
