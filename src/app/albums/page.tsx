import { listAlbums } from "@/lib/db";
import { PageHeader } from "@/components/PageHeader";

export const dynamic = "force-dynamic";

export default function AlbumsPage() {
  const albums = listAlbums();
  return (
    <div>
      <PageHeader title="albums" subtitle={`${albums.length} albums`} />
      <div className="px-8 pb-12 pt-6">
        {albums.length === 0 ? (
          <div className="text-fg-dim text-sm py-12">
            no albums yet. tracks with id3 album tags will group here.
          </div>
        ) : (
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(160px,1fr))] gap-6">
            {albums.map((a) => (
              <li key={a.name} className="group">
                <div className="aspect-square bg-surface border border-border grid place-items-center text-fg-dim text-xs group-hover:border-accent transition-colors">
                  {a.cover_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={a.cover_url}
                      alt={a.name}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    "—"
                  )}
                </div>
                <div className="mt-3 text-sm text-fg truncate">{a.name}</div>
                <div className="text-xs text-fg-muted truncate">
                  {a.artist ?? "—"} · {a.song_count}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
