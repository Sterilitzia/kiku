import { listSongs } from "@/lib/db";
import { SongList } from "@/components/SongRow";
import { PageHeader } from "@/components/PageHeader";

export const dynamic = "force-dynamic";

export default function SongsPage() {
  const songs = listSongs();
  return (
    <div>
      <PageHeader title="songs" subtitle={`${songs.length} tracks`} />
      <SongList songs={songs} />
    </div>
  );
}
