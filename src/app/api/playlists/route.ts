import { NextResponse } from "next/server";
import { listPlaylists, createPlaylist } from "@/lib/db";

export const runtime = "nodejs";

export async function GET() {
  return NextResponse.json(listPlaylists());
}

export async function POST(req: Request) {
  let body: { name?: unknown; description?: unknown };
  try {
    body = await req.json();
  } catch {
    return new NextResponse("bad json", { status: 400 });
  }
  if (typeof body.name !== "string") {
    return new NextResponse("name required", { status: 400 });
  }
  const name = body.name.trim();
  if (!name) return new NextResponse("name cannot be empty", { status: 400 });
  const description =
    typeof body.description === "string" && body.description.trim() !== ""
      ? body.description.trim()
      : null;
  const playlist = createPlaylist(name, description);
  return NextResponse.json(playlist);
}
