import { listSongs } from "@/lib/db";
import { SongsLibrary } from "@/components/SongsLibrary";
import { PageHeader } from "@/components/PageHeader";

export const dynamic = "force-dynamic";

export default function SongsPage() {
  const songs = listSongs();
  return (
    <div>
      <PageHeader title="songs" subtitle={`${songs.length} tracks`} />
      <SongsLibrary songs={songs} />
    </div>
  );
}
