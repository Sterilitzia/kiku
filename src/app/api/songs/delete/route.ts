import { NextResponse } from "next/server";
import { deleteSongs } from "@/lib/db";
import { deleteObject } from "@/lib/storage";
import { invalidateDitherCache } from "@/lib/dither";

export const runtime = "nodejs";

// { ids: string[] }: drop the rows in one transaction, then delete each
// song's audio and cover. Storage errors are swallowed so one bad object
// doesn't fail the whole batch.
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
        invalidateDitherCache(s.id);
      }
      return ops;
    })
  );

  return NextResponse.json({ deleted: deleted.length });
}
