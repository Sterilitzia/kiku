import { listAlbums } from "@/lib/db";
import { PageHeader } from "@/components/PageHeader";
import { AlbumGrid } from "@/components/AlbumGrid";

export const dynamic = "force-dynamic";

export default function AlbumsPage() {
  const albums = listAlbums();
  return (
    <div>
      <PageHeader title="albums" subtitle={`${albums.length} albums`} />
      <div className="px-8 pb-12 pt-6">
        <AlbumGrid albums={albums} />
      </div>
    </div>
  );
}
