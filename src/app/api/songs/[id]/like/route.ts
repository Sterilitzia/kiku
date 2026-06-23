import { NextResponse } from "next/server";
import { getSong, setLikedAt } from "@/lib/db";

export const runtime = "nodejs";

export async function POST(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const song = getSong(id);
  if (!song) return new NextResponse("not found", { status: 404 });
  setLikedAt(id, Date.now());
  return new NextResponse(null, { status: 204 });
}

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const song = getSong(id);
  if (!song) return new NextResponse("not found", { status: 404 });
  setLikedAt(id, null);
  return new NextResponse(null, { status: 204 });
}
