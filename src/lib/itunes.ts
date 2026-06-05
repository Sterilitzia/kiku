import "server-only";

export type LookupHit = {
  album: string | null;
  artist: string | null;
  artworkUrl: string | null;
};

// Strip noise YouTube uploaders add to song titles before searching.
export function cleanTitle(t: string): string {
  let s = t;
  s = s.replace(
    /\s*[\[\(]\s*(official\s+(music\s+)?video|official\s+audio|official\s+lyric\s+video|lyric\s+video|lyrics|audio|hd|hq|4k|mv|visualizer|video)\s*[\]\)]\s*/gi,
    " "
  );
  s = s.replace(/\s*\|\s*official.*$/i, "");
  s = s.replace(/\s+/g, " ").trim();
  return s;
}

function escapeLucene(s: string): string {
  return s.replace(/["\\]/g, "");
}

type MBRecording = {
  title: string;
  "artist-credit"?: Array<{ name?: string }>;
  releases?: Array<{
    id: string;
    title: string;
    status?: string;
    "release-group"?: { "primary-type"?: string };
  }>;
};

async function lookupMusicBrainz(
  title: string,
  artist?: string | null
): Promise<LookupHit | null> {
  const q = artist
    ? `recording:"${escapeLucene(title)}" AND artist:"${escapeLucene(artist)}"`
    : `recording:"${escapeLucene(title)}"`;
  const url = `https://musicbrainz.org/ws/2/recording/?query=${encodeURIComponent(
    q
  )}&fmt=json&limit=5`;
  try {
    const res = await fetch(url, {
      signal: AbortSignal.timeout(7000),
      headers: { "User-Agent": "kiku/0.1 (personal-use)" },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { recordings?: MBRecording[] };

    for (const rec of data.recordings ?? []) {
      const releases = rec.releases ?? [];
      const pick =
        releases.find(
          (r) =>
            r.status === "Official" &&
            r["release-group"]?.["primary-type"] === "Album"
        ) ??
        releases.find((r) => r.status === "Official") ??
        releases[0];
      if (!pick) continue;

      const artistCredit = rec["artist-credit"]?.[0]?.name ?? null;

      let artworkUrl: string | null = null;
      try {
        const ca = await fetch(
          `https://coverartarchive.org/release/${pick.id}`,
          {
            signal: AbortSignal.timeout(5000),
            headers: { "User-Agent": "kiku/0.1" },
          }
        );
        if (ca.ok) {
          const j = (await ca.json()) as {
            images?: Array<{ image: string; front?: boolean }>;
          };
          const front = j.images?.find((i) => i.front) ?? j.images?.[0];
          artworkUrl = front?.image ?? null;
        }
      } catch {}

      return { album: pick.title, artist: artistCredit, artworkUrl };
    }
    return null;
  } catch {
    return null;
  }
}

async function lookupItunes(
  title: string,
  artist?: string | null
): Promise<LookupHit | null> {
  const term = [artist, title].filter(Boolean).join(" ").trim();
  if (!term) return null;
  const url = `https://itunes.apple.com/search?term=${encodeURIComponent(
    term
  )}&entity=song&limit=1`;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(6000) });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      results?: Array<{
        collectionName?: string;
        artistName?: string;
        artworkUrl100?: string;
      }>;
    };
    const hit = data.results?.[0];
    if (!hit) return null;
    return {
      album: hit.collectionName ?? null,
      artist: hit.artistName ?? null,
      artworkUrl:
        hit.artworkUrl100?.replace("100x100bb.jpg", "600x600bb.jpg") ?? null,
    };
  } catch {
    return null;
  }
}

// MusicBrainz primary (better for indie / underground), iTunes fallback.
export async function lookupSong(
  rawTitle: string,
  artist?: string | null
): Promise<LookupHit | null> {
  const title = cleanTitle(rawTitle);
  if (!title) return null;
  const mb = await lookupMusicBrainz(title, artist);
  if (mb && mb.album) return mb;
  return lookupItunes(title, artist);
}
