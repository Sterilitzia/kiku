import "server-only";
import fs from "node:fs";
import fsp from "node:fs/promises";
import https from "node:https";
import path from "node:path";
import { Readable } from "node:stream";
import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
  ListObjectsV2Command,
} from "@aws-sdk/client-s3";
import { NodeHttpHandler } from "@smithy/node-http-handler";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

// Audio and cover bytes live either on local disk (default) or in a
// Cloudflare R2 bucket (when all R2_* env vars are set). Keys look like
// `songs/{id}.mp3`, `covers/{id}`, `playlists/{id}/cover`.

export type StorageBackend = "local" | "r2";

type StoredObject = { data: Buffer; contentType: string };

type Backend = {
  name: StorageBackend;
  put(key: string, body: Buffer | Uint8Array, contentType: string): Promise<void>;
  get(key: string): Promise<StoredObject>;
  delete(key: string): Promise<void>;
  serve(key: string, req: Request): Promise<Response>;
  usage(): Promise<{ usedBytes: number; capacityBytes: number | null }>;
};

const R2_VARS = [
  "R2_ACCOUNT_ID",
  "R2_ACCESS_KEY_ID",
  "R2_SECRET_ACCESS_KEY",
  "R2_BUCKET",
] as const;

// R2's free tier; kiku keeps working past it, Cloudflare just starts billing.
const R2_FREE_TIER_BYTES = 10 * 1024 ** 3;

function localBackend(): Backend {
  const root = path.join(process.cwd(), ".data", "media");

  function fileFor(key: string) {
    const file = path.resolve(root, key);
    if (!file.startsWith(root + path.sep)) throw new Error(`bad key: ${key}`);
    return file;
  }
  const typeFileFor = (file: string) => `${file}.type`;

  async function dirSize(dir: string): Promise<number> {
    let total = 0;
    let entries: fs.Dirent[];
    try {
      entries = await fsp.readdir(dir, { withFileTypes: true });
    } catch {
      return 0;
    }
    for (const e of entries) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) total += await dirSize(p);
      else total += (await fsp.stat(p)).size;
    }
    return total;
  }

  return {
    name: "local",

    async put(key, body, contentType) {
      const file = fileFor(key);
      await fsp.mkdir(path.dirname(file), { recursive: true });
      await fsp.writeFile(file, body);
      await fsp.writeFile(typeFileFor(file), contentType);
    },

    async get(key) {
      const file = fileFor(key);
      const [data, contentType] = await Promise.all([
        fsp.readFile(file),
        fsp
          .readFile(typeFileFor(file), "utf8")
          .catch(() => "application/octet-stream"),
      ]);
      return { data, contentType };
    },

    async delete(key) {
      const file = fileFor(key);
      await fsp.rm(file, { force: true });
      await fsp.rm(typeFileFor(file), { force: true });
    },

    async serve(key, req) {
      const file = fileFor(key);
      let size: number;
      try {
        size = (await fsp.stat(file)).size;
      } catch {
        return new Response("not found", { status: 404 });
      }
      const contentType = await fsp
        .readFile(typeFileFor(file), "utf8")
        .catch(() => "application/octet-stream");
      const headers: Record<string, string> = {
        "Content-Type": contentType,
        "Accept-Ranges": "bytes",
        "Cache-Control": "private, max-age=3600",
      };

      // Browsers seek audio with Range requests; without 206 support the
      // scrubber can't jump ahead.
      const match = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get("range") ?? "");
      if (!match || (!match[1] && !match[2])) {
        const body = Readable.toWeb(fs.createReadStream(file)) as ReadableStream;
        return new Response(body, {
          status: 200,
          headers: { ...headers, "Content-Length": String(size) },
        });
      }
      let start: number;
      let end: number;
      if (match[1]) {
        start = Number(match[1]);
        end = match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
      } else {
        start = Math.max(0, size - Number(match[2]));
        end = size - 1;
      }
      if (start >= size || start > end) {
        return new Response(null, {
          status: 416,
          headers: { "Content-Range": `bytes */${size}` },
        });
      }
      const body = Readable.toWeb(
        fs.createReadStream(file, { start, end })
      ) as ReadableStream;
      return new Response(body, {
        status: 206,
        headers: {
          ...headers,
          "Content-Length": String(end - start + 1),
          "Content-Range": `bytes ${start}-${end}/${size}`,
        },
      });
    },

    async usage() {
      const usedBytes = await dirSize(root);
      let freeBytes = 0;
      try {
        await fsp.mkdir(root, { recursive: true });
        const s = await fsp.statfs(root);
        freeBytes = s.bavail * s.bsize;
      } catch {}
      return { usedBytes, capacityBytes: usedBytes + freeBytes };
    },
  };
}

function r2Backend(env: Record<(typeof R2_VARS)[number], string>): Backend {
  const bucket = env.R2_BUCKET;
  const client = new S3Client({
    region: "auto",
    endpoint: `https://${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: env.R2_ACCESS_KEY_ID,
      secretAccessKey: env.R2_SECRET_ACCESS_KEY,
    },
    // Some networks (school/ISP middleboxes) reject TLS 1.2 to
    // *.r2.cloudflarestorage.com. Forcing TLS 1.3 sidesteps that.
    requestHandler: new NodeHttpHandler({
      httpsAgent: new https.Agent({ keepAlive: true, minVersion: "TLSv1.3" }),
    }),
  });

  return {
    name: "r2",

    async put(key, body, contentType) {
      await client.send(
        new PutObjectCommand({
          Bucket: bucket,
          Key: key,
          Body: body,
          ContentType: contentType,
        })
      );
    },

    async get(key) {
      const res = await client.send(
        new GetObjectCommand({ Bucket: bucket, Key: key })
      );
      if (!res.Body) throw new Error("empty body");
      return {
        data: Buffer.from(await res.Body.transformToByteArray()),
        contentType: res.ContentType ?? "application/octet-stream",
      };
    },

    async delete(key) {
      await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
    },

    async serve(key) {
      const url = await getSignedUrl(
        client,
        new GetObjectCommand({ Bucket: bucket, Key: key }),
        { expiresIn: 600 }
      );
      return Response.redirect(url, 302);
    },

    async usage() {
      let usedBytes = 0;
      let token: string | undefined;
      do {
        const res = await client.send(
          new ListObjectsV2Command({ Bucket: bucket, ContinuationToken: token })
        );
        for (const obj of res.Contents ?? []) usedBytes += obj.Size ?? 0;
        token = res.IsTruncated ? res.NextContinuationToken : undefined;
      } while (token);
      return { usedBytes, capacityBytes: R2_FREE_TIER_BYTES };
    },
  };
}

let backend: Backend | null = null;

function storage(): Backend {
  if (backend) return backend;
  const set = R2_VARS.filter((v) => process.env[v]?.trim());
  if (set.length === 0) {
    backend = localBackend();
  } else if (set.length === R2_VARS.length) {
    backend = r2Backend(
      Object.fromEntries(R2_VARS.map((v) => [v, process.env[v]!.trim()])) as Record<
        (typeof R2_VARS)[number],
        string
      >
    );
  } else {
    const missing = R2_VARS.filter((v) => !set.includes(v));
    throw new Error(
      `R2 is partially configured. Set ${missing.join(", ")} in .env.local, ` +
        `or remove all R2_* variables to store music on local disk.`
    );
  }
  return backend;
}

export const storageBackend = (): StorageBackend => storage().name;

// Small in-memory LRU for frequently requested objects (covers), so the first
// paint doesn't wait on a storage round trip per image.
const CACHE_TTL_MS = 60 * 60 * 1000;
const CACHE_MAX_ENTRIES = 200;
const cache = new Map<string, StoredObject & { at: number }>();

function cacheSet(key: string, value: StoredObject & { at: number }) {
  cache.delete(key);
  cache.set(key, value);
  while (cache.size > CACHE_MAX_ENTRIES) {
    const oldest = cache.keys().next().value;
    if (oldest === undefined) break;
    cache.delete(oldest);
  }
}

export async function putObject(
  key: string,
  body: Buffer | Uint8Array,
  contentType: string
) {
  await storage().put(key, body, contentType);
  if (cache.has(key)) {
    cacheSet(key, { data: Buffer.from(body), contentType, at: Date.now() });
  }
}

export async function deleteObject(key: string) {
  await storage().delete(key);
  cache.delete(key);
}

export async function getObjectCached(key: string): Promise<StoredObject> {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) {
    cacheSet(key, hit);
    return { data: hit.data, contentType: hit.contentType };
  }
  const fresh = await storage().get(key);
  cacheSet(key, { ...fresh, at: Date.now() });
  return fresh;
}

export function primeObjectCache(
  key: string,
  data: Buffer,
  contentType: string
) {
  cacheSet(key, { data, contentType, at: Date.now() });
}

export function serveObject(key: string, req: Request) {
  return storage().serve(key, req);
}

export function storageUsage() {
  return storage().usage();
}
