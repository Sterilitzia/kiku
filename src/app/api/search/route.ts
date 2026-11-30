import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const maxDuration = 30;

export type SearchResult = {
  kind: "video" | "playlist";
  id: string;
  url: string;
  title: string;
  uploader: string | null;
  duration: number | null;
  videoCount: number | null;
  thumbnailUrl: string | null;
};

// Direct calls to YouTube's internal (InnerTube) JSON API — the same endpoint
// the web clients use. One HTTP POST instead of spawning yt-dlp (which
// scrapes result pages): ~1s instead of 3-8s per query.
const UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 " +
  "(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

async function innertubeSearch(opts: {
  host: string;
  clientName: string;
  clientVersion: string;
  query: string;
  params: string;
  // InnerTube supports partial responses; a fields mask shrinks the payload
  // from ~1.5MB to ~15KB, which is most of the latency win.
  fields: string;
}): Promise<unknown> {
  const url = `https://${opts.host}/youtubei/v1/search?prettyPrint=false&fields=${encodeURIComponent(opts.fields)}`;
  const res = await fetch(url, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      origin: `https://${opts.host}`,
      "user-agent": UA,
    },
    body: JSON.stringify({
      context: {
        client: {
          clientName: opts.clientName,
          clientVersion: opts.clientVersion,
          hl: "en",
          gl: "US",
        },
      },
      query: opts.query,
      params: opts.params,
    }),
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`innertube ${res.status}`);
  return res.json();
}

function parseDuration(text: string | undefined): number | null {
  if (!text) return null;
  const parts = text.split(":").map((p) => parseInt(p, 10));
  if (parts.some((n) => isNaN(n))) return null;
  return parts.reduce((acc, n) => acc * 60 + n, 0);
}

type VideoRenderer = {
  videoId?: string;
  title?: { runs?: Array<{ text?: string }> };
  ownerText?: { runs?: Array<{ text?: string }> };
  ownerBadges?: Array<{ metadataBadgeRenderer?: { style?: string } }>;
  lengthText?: { simpleText?: string };
  thumbnail?: { thumbnails?: Array<{ url?: string; width?: number }> };
};

const VIDEO_FIELDS =
  "contents.twoColumnSearchResultsRenderer.primaryContents.sectionListRenderer" +
  ".contents.itemSectionRenderer.contents.videoRenderer(videoId,title.runs.text," +
  "ownerText.runs.text,ownerBadges,lengthText.simpleText,thumbnail.thumbnails)";

async function searchVideos(q: string, limit: number): Promise<SearchResult[]> {
  const data = (await innertubeSearch({
    host: "www.youtube.com",
    clientName: "WEB",
    clientVersion: "2.20250110.00.00",
    query: q,
    params: "EgIQAQ==", // filter: type=video (drops shorts/channel shelves)
    fields: VIDEO_FIELDS,
  })) as {
    contents?: {
      twoColumnSearchResultsRenderer?: {
        primaryContents?: {
          sectionListRenderer?: {
            contents?: Array<{
              itemSectionRenderer?: {
                contents?: Array<{ videoRenderer?: VideoRenderer }>;
              };
            }>;
          };
        };
      };
    };
  };

  const sections =
    data.contents?.twoColumnSearchResultsRenderer?.primaryContents
      ?.sectionListRenderer?.contents ?? [];
  const videos: VideoRenderer[] = [];
  for (const s of sections) {
    for (const it of s.itemSectionRenderer?.contents ?? []) {
      if (it.videoRenderer?.videoId) videos.push(it.videoRenderer);
    }
  }

  // Re-rank for music relevance: official artist uploads float up, hour-long
  // mixes/compilations sink. Base score preserves YouTube's own order.
  const scored = videos.map((v, i) => {
    const owner = v.ownerText?.runs?.[0]?.text ?? "";
    const badges = (v.ownerBadges ?? []).map(
      (b) => b.metadataBadgeRenderer?.style ?? ""
    );
    const dur = parseDuration(v.lengthText?.simpleText);
    let score = i;
    if (badges.includes("BADGE_STYLE_TYPE_VERIFIED_ARTIST")) score -= 5;
    else if (owner.endsWith(" - Topic")) score -= 5;
    else if (badges.includes("BADGE_STYLE_TYPE_VERIFIED")) score -= 1;
    if (dur !== null && dur > 1200) score += 8; // >20min: almost surely a mix
    else if (dur !== null && dur > 600) score += 3;
    return { v, score, dur };
  });
  scored.sort((a, b) => a.score - b.score);

  return scored.slice(0, limit).map(({ v, dur }) => {
    const thumbs = v.thumbnail?.thumbnails ?? [];
    return {
      kind: "video" as const,
      id: v.videoId!,
      url: `https://www.youtube.com/watch?v=${v.videoId}`,
      title: v.title?.runs?.map((r) => r.text).join("") ?? "(untitled)",
      uploader: v.ownerText?.runs?.[0]?.text ?? null,
      duration: dur,
      videoCount: null,
      thumbnailUrl: thumbs[thumbs.length - 1]?.url ?? null,
    };
  });
}

type MusicItem = {
  flexColumns?: Array<{
    musicResponsiveListItemFlexColumnRenderer?: {
      text?: { runs?: Array<{ text?: string }> };
    };
  }>;
  thumbnail?: {
    musicThumbnailRenderer?: {
      thumbnail?: { thumbnails?: Array<{ url?: string; width?: number }> };
    };
  };
  overlay?: {
    musicItemThumbnailOverlayRenderer?: {
      content?: {
        musicPlayButtonRenderer?: {
          playNavigationEndpoint?: {
            watchPlaylistEndpoint?: { playlistId?: string };
          };
        };
      };
    };
  };
};

const ALBUM_FIELDS =
  "contents.tabbedSearchResultsRenderer.tabs.tabRenderer.content" +
  ".sectionListRenderer.contents.musicShelfRenderer.contents" +
  ".musicResponsiveListItemRenderer(flexColumns,thumbnail,overlay" +
  ".musicItemThumbnailOverlayRenderer.content.musicPlayButtonRenderer" +
  ".playNavigationEndpoint)";

// YT Music album search: returns real albums with their OLAK5uy_ audio
// playlist — clean per-track audio, unlike user-made playlist scraping.
async function searchAlbums(q: string, limit: number): Promise<SearchResult[]> {
  const data = (await innertubeSearch({
    host: "music.youtube.com",
    clientName: "WEB_REMIX",
    clientVersion: "1.20260915.14.00",
    query: q,
    params: "EgWKAQIYAWoMEA4QChADEAQQCRAF", // filter: albums
    fields: ALBUM_FIELDS,
  })) as {
    contents?: {
      tabbedSearchResultsRenderer?: {
        tabs?: Array<{
          tabRenderer?: {
            content?: {
              sectionListRenderer?: {
                contents?: Array<{
                  musicShelfRenderer?: {
                    contents?: Array<{
                      musicResponsiveListItemRenderer?: MusicItem;
                    }>;
                  };
                }>;
              };
            };
          };
        }>;
      };
    };
  };

  const sections =
    data.contents?.tabbedSearchResultsRenderer?.tabs?.[0]?.tabRenderer?.content
      ?.sectionListRenderer?.contents ?? [];
  const out: SearchResult[] = [];
  for (const s of sections) {
    for (const c of s.musicShelfRenderer?.contents ?? []) {
      const item = c.musicResponsiveListItemRenderer;
      if (!item) continue;
      const playlistId =
        item.overlay?.musicItemThumbnailOverlayRenderer?.content
          ?.musicPlayButtonRenderer?.playNavigationEndpoint
          ?.watchPlaylistEndpoint?.playlistId;
      if (!playlistId) continue;

      const cols = (item.flexColumns ?? []).map((f) =>
        (f.musicResponsiveListItemFlexColumnRenderer?.text?.runs ?? [])
          .map((r) => r.text ?? "")
          .join("")
      );
      let title = cols[0] || "(untitled)";
      // Clean up release-type prefixes ("Album - X" / "Single - X").
      title = title.replace(/^(album|single|ep)\s*[-\u2013\u2014]\s*/i, '');
      // Subtitle looks like "Album • Radiohead • 2007" — drop the type word.
      const subtitleParts = (cols[1] ?? "")
        .split("•")
        .map((p) => p.trim())
        .filter(Boolean);
      const uploader =
        subtitleParts.length > 1
          ? subtitleParts.slice(1).join(" · ")
          : (subtitleParts[0] ?? null);

      const thumbs =
        item.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails ?? [];
      // Search thumbs are tiny (60px); googleusercontent lets us rewrite the
      // size suffix for a sharper image in the results list.
      const rawThumb = thumbs[thumbs.length - 1]?.url ?? null;
      const thumbnailUrl =
        rawThumb?.replace(/=w\d+-h\d+/, "=w226-h226") ?? null;

      out.push({
        kind: "playlist",
        id: playlistId,
        url: `https://www.youtube.com/playlist?list=${playlistId}`,
        title,
        uploader,
        duration: null,
        videoCount: null,
        thumbnailUrl,
      });
      if (out.length >= limit) return out;
    }
  }
  return out;
}

type CacheEntry = { results: SearchResult[]; at: number };
const cache = new Map<string, CacheEntry>();
const CACHE_TTL_MS = 5 * 60 * 1000;

// Turn raw fetch/abort errors into something a human can act on. The common
// case: a network that DNS-blocks YouTube (school/work filters) — the request
// blackholes until the abort timeout fires.
function errMsg(e: unknown): string {
  const m = e instanceof Error ? e.message : String(e);
  if (/timeout|aborted/i.test(m)) {
    return "youtube unreachable (timed out) — this network may be blocking it";
  }
  if (/fetch failed|ENOTFOUND|ECONNREFUSED|ECONNRESET/i.test(m)) {
    return "youtube unreachable — this network may be blocking it";
  }
  return m;
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  const q = url.searchParams.get("q")?.trim() ?? "";
  if (q.length < 2) return NextResponse.json([]);

  const cacheKey = q.toLowerCase();
  const hit = cache.get(cacheKey);
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) {
    return NextResponse.json(hit.results);
  }

  // Albums (YT Music) and videos (YouTube) in parallel. If one source fails the
  // other is still served; if both fail the user gets a real error instead of
  // an empty result, and nothing is cached so a retry tries again.
  const [albumsRes, videosRes] = await Promise.allSettled([
    searchAlbums(q, 5),
    searchVideos(q, 10),
  ]);
  if (albumsRes.status === "rejected" && videosRes.status === "rejected") {
    return new NextResponse(errMsg(videosRes.reason), { status: 502 });
  }
  const albums = albumsRes.status === "fulfilled" ? albumsRes.value : [];
  const videos = videosRes.status === "fulfilled" ? videosRes.value : [];
  // Albums first — they're whole albums, more valuable per row.
  const results = [...albums, ...videos];
  cache.set(cacheKey, { results, at: Date.now() });
  return NextResponse.json(results);
}
