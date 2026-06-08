import Link from "next/link";
import { notFound } from "next/navigation";
import { getSongsByAlbum } from "@/lib/db";
import { PageHeader } from "@/components/PageHeader";
import { SongsLibrary } from "@/components/SongsLibrary";

export const dynamic = "force-dynamic";

export default async function AlbumDetailPage({
  params,
}: {
  params: Promise<{ name: string }>;
}) {
  const { name: encoded } = await params;
  const name = decodeURIComponent(encoded);
  const songs = getSongsByAlbum(name);
  if (songs.length === 0) notFound();
  const artist = songs[0]?.artist ?? null;
  return (
    <div>
      <PageHeader
        title={name}
        subtitle={`${songs.length} ${songs.length === 1 ? "track" : "tracks"}${
          artist ? ` · ${artist}` : ""
        }`}
        kicker={
          <Link
            href="/albums"
            className="hover:text-fg transition-colors"
          >
            ← albums
          </Link>
        }
      />
      <SongsLibrary songs={songs} />
    </div>
  );
}
