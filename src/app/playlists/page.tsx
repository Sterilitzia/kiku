import { listPlaylists } from "@/lib/db";
import { PageHeader } from "@/components/PageHeader";

export const dynamic = "force-dynamic";

export default function PlaylistsPage() {
  const playlists = listPlaylists();
  return (
    <div>
      <PageHeader title="playlists" subtitle={`${playlists.length} playlists`} />
      <div className="px-8 pb-12 pt-6 text-fg-dim text-sm">
        {playlists.length === 0
          ? "no playlists yet. crud coming next phase."
          : playlists.map((p) => (
              <div key={p.id} className="py-2">
                {p.name} <span className="text-fg-dim">· {p.song_count}</span>
              </div>
            ))}
      </div>
    </div>
  );
}
