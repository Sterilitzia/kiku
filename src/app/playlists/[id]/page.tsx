import Link from "next/link";
import { notFound } from "next/navigation";
import { getPlaylist, getPlaylistSongs } from "@/lib/db";
import { PlaylistDetail } from "@/components/PlaylistDetail";
import { SongsLibrary } from "@/components/SongsLibrary";

export const dynamic = "force-dynamic";

export default async function PlaylistDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const playlist = getPlaylist(id);
  if (!playlist) notFound();
  const songs = getPlaylistSongs(id);
  return (
    <div>
      <div className="px-8 pt-6">
        <Link
          href="/playlists"
          className="text-[10px] uppercase tracking-[0.2em] text-fg-dim hover:text-fg transition-colors"
        >
          ← playlists
        </Link>
      </div>
      <PlaylistDetail playlist={playlist} />
      <SongsLibrary songs={songs} removeFromPlaylistId={id} />
    </div>
  );
}
