// Server component — re-renders on every router.refresh() so the counts
// stay current after ingests, deletes, likes, playlist changes, etc.
// No client fetching / polling required.
import { getStats } from "@/lib/db";

export function LibraryStats() {
  const s = getStats();
  return (
    <div className="px-5 py-3 text-[10px] text-fg-dim font-mono leading-relaxed border-t border-border shrink-0">
      <div className="flex justify-between">
        <span>{s.songs} tracks</span>
        <span>{s.albums} albums</span>
      </div>
      <div className="flex justify-between mt-0.5">
        <span>{s.playlists} playlists</span>
        <span>{s.liked} liked</span>
      </div>
    </div>
  );
}
