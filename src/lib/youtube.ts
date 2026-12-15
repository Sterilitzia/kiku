import "server-only";
import { spawn } from "node:child_process";
import { readFile } from "node:fs/promises";
import {
  processAudioBuffer,
  formatFromPath,
  findThumbnailOnDisk,
  fetchCoverFromUrl,
} from "./ingest";

function ytDlp(args: string[], url: string): Promise<string> {
  // YT_COOKIES_FROM_BROWSER lets yt-dlp reuse a local browser session when
  // YouTube answers with "Sign in to confirm you're not a bot".
  const browser = process.env.YT_COOKIES_FROM_BROWSER?.trim();
  const fullArgs = browser
    ? [...args, "--cookies-from-browser", browser, url]
    : [...args, url];

  return new Promise((resolve, reject) => {
    const p = spawn("yt-dlp", fullArgs, { stdio: ["ignore", "pipe", "pipe"] });
    let out = "";
    let err = "";
    p.stdout.on("data", (d) => (out += d.toString()));
    p.stderr.on("data", (d) => (err += d.toString()));
    p.on("error", (e: NodeJS.ErrnoException) => {
      reject(
        e.code === "ENOENT"
          ? new Error(
              "yt-dlp is not installed or not on PATH. Install yt-dlp and ffmpeg to add music from YouTube."
            )
          : e
      );
    });
    p.on("close", (code) => {
      if (code === 0) resolve(out);
      else {
        // YouTube changes often, and most yt-dlp failures are fixed by updating it.
        const reason = err.trim() || `yt-dlp exited with code ${code}`;
        reject(new Error(`${reason} (if this keeps happening, update yt-dlp)`));
      }
    });
  });
}

export async function probePlaylist(
  url: string
): Promise<{ title: string; videoUrls: string[] }> {
  const data = JSON.parse(await ytDlp(["-J", "--flat-playlist"], url)) as {
    title?: string;
    entries?: Array<{ url?: string; id?: string } | null>;
  };
  if (!data.entries?.length) {
    throw new Error("URL doesn't appear to contain a playlist");
  }

  // YouTube Music prefixes titles with the release type ("Album - In Rainbows").
  const title = (data.title && data.title !== "NA" ? data.title : "Untitled Album")
    .trim()
    .replace(/^(album|single|ep)\s*[-–—]\s*/i, "");

  const videoUrls = data.entries
    .map((e) =>
      e?.url ?? (e?.id ? `https://www.youtube.com/watch?v=${e.id}` : null)
    )
    .filter((u): u is string => !!u);

  return { title, videoUrls };
}

// Downloads one video's audio to `outTemplate` (a yt-dlp -o template) and
// adds it to the library.
export async function ingestYouTubeVideo(
  videoUrl: string,
  outTemplate: string,
  opts: { overrideAlbum?: string } = {}
) {
  const stdout = await ytDlp(
    [
      "--quiet",
      "--no-warnings",
      "--no-playlist",
      "-f",
      "bestaudio/best",
      "--extract-audio",
      "--audio-format",
      "m4a",
      "--add-metadata",
      "--no-mtime",
      "--write-thumbnail",
      "--print",
      "after_move:%(filepath)s",
      // Thumbnail URL as a fallback when --write-thumbnail produced nothing.
      "--print",
      "after_move:%(thumbnail)s",
      "-o",
      outTemplate,
    ],
    videoUrl
  );
  const [filepath, thumbnail] = stdout.trim().split("\n").filter(Boolean);
  if (!filepath) throw new Error(`yt-dlp produced no file for ${videoUrl}`);

  const [buf, diskCover] = await Promise.all([
    readFile(filepath),
    findThumbnailOnDisk(filepath),
  ]);
  const externalCover =
    diskCover ??
    (await fetchCoverFromUrl(thumbnail && thumbnail !== "NA" ? thumbnail : null));

  return processAudioBuffer({
    buf,
    format: formatFromPath(filepath),
    source: "youtube",
    source_url: videoUrl,
    overrideAlbum: opts.overrideAlbum,
    externalCover,
  });
}
