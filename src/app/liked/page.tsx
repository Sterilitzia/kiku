import { listLikedSongs } from "@/lib/db";
import { PageHeader } from "@/components/PageHeader";
import { SongsLibrary } from "@/components/SongsLibrary";

export const dynamic = "force-dynamic";

export default function LikedPage() {
  const songs = listLikedSongs();
  return (
    <div>
      <PageHeader
        title="liked"
        subtitle={`${songs.length} ${songs.length === 1 ? "track" : "tracks"}`}
      />
      <SongsLibrary songs={songs} />
    </div>
  );
}
