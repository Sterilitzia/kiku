import { NextResponse } from "next/server";
import { getSong } from "@/lib/db";
import { getObjectCached } from "@/lib/storage";
import { getDitheredCover } from "@/lib/dither";

export const runtime = "nodejs";

// Covers never change after ingest, so they get a long browser cache.
// `?dither=<px>` serves the Atkinson-dithered variant at that resolution
// (rendered once server-side and cached to disk, see lib/dither).
export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const song = getSong(id);
  if (!song || !song.cover_url) {
    return new NextResponse("not found", {
      status: 404,
      headers: { "Cache-Control": "no-store" },
    });
  }

  const ditherParam = new URL(req.url).searchParams.get("dither");
  if (ditherParam !== null) {
    try {
      const png = await getDitheredCover(id, Number(ditherParam));
      return new NextResponse(png as unknown as BodyInit, {
        status: 200,
        headers: {
          "Content-Type": "image/png",
          // Dithered output is deterministic per (id, res) and ids are
          // unique+immutable, so it never needs revalidation.
          "Cache-Control": "public, max-age=31536000, immutable",
          "Content-Length": String(png.byteLength),
        },
      });
    } catch (e) {
      return new NextResponse((e as Error).message, { status: 502 });
    }
  }

  try {
    const { data, contentType } = await getObjectCached(`covers/${id}`);
    return new NextResponse(data as unknown as BodyInit, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "public, max-age=86400",
        "Content-Length": String(data.byteLength),
      },
    });
  } catch (e) {
    return new NextResponse((e as Error).message, { status: 502 });
  }
}
