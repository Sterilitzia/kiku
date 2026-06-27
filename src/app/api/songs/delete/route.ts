import { NextResponse } from "next/server";
import { deleteSongs } from "@/lib/db";
import { deleteObject } from "@/lib/r2";

export const runtime = "nodejs";

// Bulk delete: { ids: string[] } → drop the SQLite rows in one tx, then
// tear down the R2 objects (audio + cover for each). R2 errors are swallowed
// so a single bad object doesn't poison the whole batch.
export async function POST(req: Request) {
  let body: { ids?: unknown };
  try {
    body = await req.json();
  } catch {
    return new NextResponse("bad json", { status: 400 });
  }
  const rawIds = body.ids;
  if (!Array.isArray(rawIds) || rawIds.length === 0) {
    return new NextResponse("ids required", { status: 400 });
  }
  const ids = rawIds.filter((x): x is string => typeof x === "string");
  if (ids.length === 0) {
    return new NextResponse("ids must be strings", { status: 400 });
  }

  const deleted = deleteSongs(ids);

  await Promise.all(
    deleted.flatMap((s) => {
      const ops: Promise<unknown>[] = [
        deleteObject(s.storage_key).catch(() => {}),
      ];
      if (s.cover_url) {
        ops.push(deleteObject(`covers/${s.id}`).catch(() => {}));
      }
      return ops;
    })
  );

  return NextResponse.json({ deleted: deleted.length });
}
