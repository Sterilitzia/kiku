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
  if (!song || !song.cover_url)
    return new NextResponse("not found", { status: 404 });
  const url = await presignGet(`covers/${id}`, 600);
  return NextResponse.redirect(url, 302);
}
