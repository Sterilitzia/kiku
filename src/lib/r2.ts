import "server-only";
import https from "node:https";
import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
  ListObjectsV2Command,
} from "@aws-sdk/client-s3";
import { NodeHttpHandler } from "@smithy/node-http-handler";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

const ACCOUNT_ID = process.env.R2_ACCOUNT_ID;
const ACCESS_KEY_ID = process.env.R2_ACCESS_KEY_ID;
const SECRET_ACCESS_KEY = process.env.R2_SECRET_ACCESS_KEY;
const BUCKET = process.env.R2_BUCKET;

// Some networks (school/ISP middleboxes) reject TLS 1.2 to
// *.r2.cloudflarestorage.com. Forcing TLS 1.3 sidesteps that.
const httpsAgent = new https.Agent({
  keepAlive: true,
  minVersion: "TLSv1.3",
});

let _client: S3Client | null = null;
function client() {
  if (!ACCOUNT_ID || !ACCESS_KEY_ID || !SECRET_ACCESS_KEY || !BUCKET) {
    throw new Error(
      "R2 not configured. Set R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET in .env.local"
    );
  }
  if (_client) return _client;
  _client = new S3Client({
    region: "auto",
    endpoint: `https://${ACCOUNT_ID}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: ACCESS_KEY_ID,
      secretAccessKey: SECRET_ACCESS_KEY,
    },
    requestHandler: new NodeHttpHandler({ httpsAgent }),
  });
  return _client;
}

export function bucket() {
  if (!BUCKET) throw new Error("R2_BUCKET not set");
  return BUCKET;
}

export async function putObject(
  key: string,
  body: Buffer | Uint8Array,
  contentType: string
) {
  await client().send(
    new PutObjectCommand({
      Bucket: bucket(),
      Key: key,
      Body: body,
      ContentType: contentType,
    })
  );
}

export async function presignGet(key: string, expiresSeconds = 300) {
  return getSignedUrl(
    client(),
    new GetObjectCommand({ Bucket: bucket(), Key: key }),
    { expiresIn: expiresSeconds }
  );
}

export async function deleteObject(key: string) {
  await client().send(
    new DeleteObjectCommand({ Bucket: bucket(), Key: key })
  );
  invalidateObjectCache(key);
}

// In-memory LRU for small frequently-fetched objects (covers). Map preserves
// insertion order, so we get LRU by delete-then-set on hit and evicting the
// oldest key when over cap. Browser also caches via Cache-Control headers;
// this layer just kills the first-paint round-trip per cover.
type CachedObject = { data: Buffer; contentType: string; at: number };
const objectCache = new Map<string, CachedObject>();
const OBJECT_CACHE_TTL_MS = 60 * 60 * 1000;
const OBJECT_CACHE_MAX_ENTRIES = 200;

function cacheSet(key: string, value: CachedObject) {
  if (objectCache.has(key)) objectCache.delete(key);
  objectCache.set(key, value);
  while (objectCache.size > OBJECT_CACHE_MAX_ENTRIES) {
    const oldest = objectCache.keys().next().value;
    if (oldest === undefined) break;
    objectCache.delete(oldest);
  }
}

export async function getObject(
  key: string
): Promise<{ data: Buffer; contentType: string }> {
  const result = await client().send(
    new GetObjectCommand({ Bucket: bucket(), Key: key })
  );
  if (!result.Body) throw new Error("empty body");
  const data = Buffer.from(await result.Body.transformToByteArray());
  return {
    data,
    contentType: result.ContentType ?? "application/octet-stream",
  };
}

export async function getObjectCached(
  key: string
): Promise<{ data: Buffer; contentType: string }> {
  const hit = objectCache.get(key);
  if (hit && Date.now() - hit.at < OBJECT_CACHE_TTL_MS) {
    cacheSet(key, hit);
    return { data: hit.data, contentType: hit.contentType };
  }
  const fresh = await getObject(key);
  cacheSet(key, { ...fresh, at: Date.now() });
  return fresh;
}

// Warm the cache with bytes we already have in memory (e.g. at ingest time)
// so the first /api/cover/[id] hit doesn't round-trip to R2.
export function primeObjectCache(
  key: string,
  data: Buffer,
  contentType: string
) {
  cacheSet(key, { data, contentType, at: Date.now() });
}

export function invalidateObjectCache(key: string) {
  objectCache.delete(key);
}

// Walks the bucket, summing object sizes. Pages through ContinuationToken so
// it works past 1000 objects. Callers should cache — this hits R2 over the
// wire each time.
export async function listBucketUsageBytes(): Promise<number> {
  let total = 0;
  let token: string | undefined;
  do {
    const res = await client().send(
      new ListObjectsV2Command({
        Bucket: bucket(),
        ContinuationToken: token,
      })
    );
    for (const obj of res.Contents ?? []) {
      total += obj.Size ?? 0;
    }
    token = res.IsTruncated ? res.NextContinuationToken : undefined;
  } while (token);
  return total;
}
