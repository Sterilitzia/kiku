import { NextResponse } from "next/server";
import { getSong } from "@/lib/db";
import { serveObject } from "@/lib/storage";

export const runtime = "nodejs";

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const song = getSong(id);
  if (!song) return new NextResponse("not found", { status: 404 });
  return serveObject(song.storage_key, req);
}
