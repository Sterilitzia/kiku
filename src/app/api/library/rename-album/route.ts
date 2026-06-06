import { NextResponse } from "next/server";
import { renameAlbum } from "@/lib/db";

export const runtime = "nodejs";

export async function POST(req: Request) {
  let body: { from?: unknown; to?: unknown };
  try {
    body = await req.json();
  } catch {
    return new NextResponse("bad json", { status: 400 });
  }
  if (typeof body.from !== "string" || typeof body.to !== "string") {
    return new NextResponse("from and to must be strings", { status: 400 });
  }
  const from = body.from.trim();
  const to = body.to.trim();
  if (!from || !to) {
    return new NextResponse("from and to required", { status: 400 });
  }
  if (from === to) return NextResponse.json({ ok: true, changed: 0 });
  renameAlbum(from, to);
  return NextResponse.json({ ok: true });
}
