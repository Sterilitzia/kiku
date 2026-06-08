import { listPlaylists } from "@/lib/db";
import { PageHeader } from "@/components/PageHeader";
import { PlaylistGrid } from "@/components/PlaylistGrid";

export const dynamic = "force-dynamic";

export default function PlaylistsPage() {
  const playlists = listPlaylists();
  return (
    <div>
      <PageHeader
        title="playlists"
        subtitle={`${playlists.length} ${
          playlists.length === 1 ? "playlist" : "playlists"
        }`}
      />
      <div className="px-8 pb-12 pt-6">
        <PlaylistGrid playlists={playlists} />
      </div>
    </div>
  );
}
