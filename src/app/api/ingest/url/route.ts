import { NextResponse } from "next/server";
import { processAudioBuffer, FMT_MP3 } from "@/lib/ingest";

export const runtime = "nodejs";

const MAX_BYTES = 100 * 1024 * 1024;

export async function POST(req: Request) {
  let url: string;
  try {
    ({ url } = await req.json());
  } catch {
    return new NextResponse("bad json", { status: 400 });
  }
  if (!url || typeof url !== "string") {
    return new NextResponse("missing url", { status: 400 });
  }

  let res: Response;
  try {
    res = await fetch(url);
  } catch (e) {
    return new NextResponse(`fetch failed: ${(e as Error).message}`, {
      status: 502,
    });
  }
  if (!res.ok) {
    return new NextResponse(`upstream ${res.status}`, { status: 502 });
  }
  const cl = Number(res.headers.get("content-length") ?? 0);
  if (cl && cl > MAX_BYTES) {
    return new NextResponse("file too large", { status: 413 });
  }
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.byteLength > MAX_BYTES) {
    return new NextResponse("file too large", { status: 413 });
  }

  const fallbackTitle = decodeURIComponent(
    url.split("/").pop()?.replace(/\.mp3$/i, "") ?? "untitled"
  );

  try {
    const song = await processAudioBuffer({
      buf,
      format: FMT_MP3,
      source: "url",
      source_url: url,
      fallbackTitle,
    });
    return NextResponse.json(song);
  } catch (e) {
    return new NextResponse((e as Error).message, { status: 500 });
  }
}
