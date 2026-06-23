import { NextResponse } from "next/server";
import { spawn } from "node:child_process";

export const runtime = "nodejs";
export const maxDuration = 30;

type FlatEntry = {
  id?: string;
  title?: string;
  url?: string;
  uploader?: string;
  channel?: string;
  duration?: number;
  thumbnails?: Array<{ url?: string; width?: number; height?: number }>;
  thumbnail?: string;
  playlist_count?: number;
  _type?: string;
};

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

function execYtDlp(args: string[], timeoutMs = 15000): Promise<string> {
  return new Promise((resolve, reject) => {
    const p = spawn("yt-dlp", args, { stdio: ["ignore", "pipe", "pipe"] });
    let out = "";
    let err = "";
    const t = setTimeout(() => {
      p.kill("SIGTERM");
      reject(new Error("yt-dlp timed out"));
    }, timeoutMs);
    p.stdout.on("data", (d) => (out += d.toString()));
    p.stderr.on("data", (d) => (err += d.toString()));
    p.on("error", (e) => {
      clearTimeout(t);
      reject(e);
    });
    p.on("close", (code) => {
      clearTimeout(t);
      if (code === 0) resolve(out);
      else reject(new Error(err.trim() || `yt-dlp exited ${code}`));
    });
  });
}

function withCookies(args: string[]): string[] {
  const browser = process.env.YT_COOKIES_FROM_BROWSER?.trim();
  if (!browser) return args;
  return ["--cookies-from-browser", browser, ...args];
}

function pickThumbnail(e: FlatEntry): string | null {
  if (e.thumbnail) return e.thumbnail;
  const list = e.thumbnails ?? [];
  if (list.length === 0) return null;
  const sorted = [...list].sort((a, b) => (a.width ?? 0) - (b.width ?? 0));
  const mid = sorted[Math.floor(sorted.length / 2)] ?? sorted[0];
  return mid?.url ?? null;
}

async function searchVideos(
  q: string,
  limit: number
): Promise<SearchResult[]> {
  const args = withCookies([
    "-J",
    "--flat-playlist",
    "--quiet",
    "--no-warnings",
    `ytsearch${limit}:${q}`,
  ]);
  const json = await execYtDlp(args);
  const data = JSON.parse(json) as { entries?: FlatEntry[] };
  return (data.entries ?? [])
    .filter((e): e is FlatEntry & { id: string } => !!e.id)
    .map((e) => ({
      kind: "video" as const,
      id: e.id,
      url: e.url || `https://www.youtube.com/watch?v=${e.id}`,
      title: e.title ?? "(untitled)",
      uploader: e.uploader ?? e.channel ?? null,
      duration: typeof e.duration === "number" ? e.duration : null,
      videoCount: null,
      thumbnailUrl: pickThumbnail(e),
    }));
}

async function searchPlaylists(
  q: string,
  limit: number
): Promise<SearchResult[]> {
  // sp=EgIQAw== is YouTube's "Type: Playlist" search filter token.
  const searchUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(
    q
  )}&sp=EgIQAw%3D%3D`;
  const args = withCookies([
    "-J",
    "--flat-playlist",
    "--quiet",
    "--no-warnings",
    "--playlist-end",
    String(limit),
    searchUrl,
  ]);
  const json = await execYtDlp(args);
  const data = JSON.parse(json) as { entries?: FlatEntry[] };
  return (data.entries ?? [])
    .filter((e): e is FlatEntry & { id: string } => !!e.id)
    .filter(
      (e) =>
        e._type === "playlist" ||
        e._type === "url" ||
        (e.url ?? "").includes("list=") ||
        (e.url ?? "").includes("/playlist")
    )
    .map((e) => ({
      kind: "playlist" as const,
      id: e.id,
      url: e.url || `https://www.youtube.com/playlist?list=${e.id}`,
      title: e.title ?? "(untitled)",
      uploader: e.uploader ?? e.channel ?? null,
      duration: null,
      videoCount:
        typeof e.playlist_count === "number" ? e.playlist_count : null,
      thumbnailUrl: pickThumbnail(e),
    }));
}

type CacheEntry = { results: SearchResult[]; at: number };
const cache = new Map<string, CacheEntry>();
const CACHE_TTL_MS = 5 * 60 * 1000;

export async function GET(req: Request) {
  const url = new URL(req.url);
  const q = url.searchParams.get("q")?.trim() ?? "";
  if (q.length < 2) return NextResponse.json([]);

  const cacheKey = q.toLowerCase();
  const hit = cache.get(cacheKey);
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) {
    return NextResponse.json(hit.results);
  }

  try {
    // Two YouTube queries in parallel. If either fails, return what we have.
    const [playlists, videos] = await Promise.all([
      searchPlaylists(q, 5).catch(() => [] as SearchResult[]),
      searchVideos(q, 10).catch(() => [] as SearchResult[]),
    ]);
    // Playlists first — they're whole albums, more valuable per row.
    const results = [...playlists, ...videos];
    cache.set(cacheKey, { results, at: Date.now() });
    return NextResponse.json(results);
  } catch (e) {
    return new NextResponse((e as Error).message, { status: 502 });
  }
}
