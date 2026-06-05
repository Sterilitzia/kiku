import { NextResponse } from "next/server";
import { getSong } from "@/lib/db";
import { presignGet } from "@/lib/r2";

export const runtime = "nodejs";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const song = getSong(id);
  if (!song) return new NextResponse("not found", { status: 404 });
  const url = await presignGet(song.storage_key, 600);
  return NextResponse.redirect(url, 302);
}
