import { AwsClient } from "aws4fetch";
import { imageTypes, type ImageType } from "../../shared/schema";
import type { AppEnv } from "./auth";

export type R2Env = Pick<
  AppEnv["Bindings"],
  "R2_ACCOUNT_ID" | "R2_ACCESS_KEY_ID" | "R2_SECRET_ACCESS_KEY" | "R2_BUCKET"
>;

export const UPLOAD_URL_TTL = 600; // presigned upload links live 10 minutes

const EXT: Record<ImageType, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};
const TYPE_BY_EXT: Record<string, ImageType> = {
  jpg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
};
const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const PENDING_KEY = new RegExp(`^pending/(${UUID})\\.(jpg|png|webp)$`);

export function isR2Configured(env: R2Env): boolean {
  return Boolean(
    env.R2_ACCOUNT_ID &&
    env.R2_ACCESS_KEY_ID &&
    env.R2_SECRET_ACCESS_KEY &&
    env.R2_BUCKET,
  );
}

// ---------- Keys (the server always chooses them; the browser's filename is never used) ----------

export function newPendingKey(contentType: ImageType): string {
  return `pending/${crypto.randomUUID()}.${EXT[contentType]}`;
}

// Maps pending/<uuid>.<ext> to images/<uuid>.<ext>. Returns null for anything else.
export function pendingToFinalKey(pendingKey: string): string | null {
  const m = PENDING_KEY.exec(pendingKey);
  return m ? `images/${m[1]}.${m[2]}` : null;
}

export function typeForKey(key: string): ImageType | null {
  return TYPE_BY_EXT[key.split(".").pop() ?? ""] ?? null;
}

// ---------- Checking the real file bytes ----------

const ascii = (b: Uint8Array, from: number, to: number) =>
  String.fromCharCode(...b.slice(from, to));

export function detectImageType(b: Uint8Array): ImageType | null {
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff)
    return "image/jpeg";
  if (
    b.length >= 8 &&
    [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((v, i) => b[i] === v)
  ) {
    return "image/png";
  }
  if (b.length >= 12 && ascii(b, 0, 4) === "RIFF" && ascii(b, 8, 12) === "WEBP")
    return "image/webp";
  return null;
}

// ---------- R2 via the S3 API (same code path locally and in production) ----------

const client = (env: R2Env) =>
  new AwsClient({
    accessKeyId: env.R2_ACCESS_KEY_ID!,
    secretAccessKey: env.R2_SECRET_ACCESS_KEY!,
    service: "s3",
    region: "auto",
  });

const objectUrl = (env: R2Env, key: string) =>
  `https://${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com/${env.R2_BUCKET}/${key}`;

const r2Fetch = (env: R2Env, key: string, init: RequestInit = {}) =>
  client(env).fetch(objectUrl(env, key), {
    ...init,
    signal: AbortSignal.timeout(15_000),
  });

// A link the browser can use to PUT one file directly to R2 (no secrets involved).
export async function presignUpload(env: R2Env, key: string): Promise<string> {
  const url = new URL(objectUrl(env, key));
  url.searchParams.set("X-Amz-Expires", String(UPLOAD_URL_TTL));
  const signed = await client(env).sign(url.toString(), {
    method: "PUT",
    aws: { signQuery: true },
  });
  return signed.url;
}

export type ObjectInfo = { size: number; detectedType: ImageType | null };

// Reads the first bytes of the stored object. Returns null when it does not exist.
export async function inspectObject(
  env: R2Env,
  key: string,
): Promise<ObjectInfo | null> {
  const res = await r2Fetch(env, key, { headers: { Range: "bytes=0-15" } });
  if (res.status === 404) return null;
  if (res.status === 416) return { size: 0, detectedType: null }; // empty object
  if (res.status !== 206 && !res.ok)
    throw new Error(`R2 read failed: ${res.status}`);
  const bytes = new Uint8Array(await res.arrayBuffer());
  const range = res.headers.get("Content-Range"); // "bytes 0-15/12345"
  const size = range
    ? Number(range.split("/")[1])
    : Number(res.headers.get("Content-Length"));
  return { size, detectedType: detectImageType(bytes) };
}

// Server-side copy. The stored Content-Type is set from the verified type, not from the browser.
export async function copyObject(
  env: R2Env,
  from: string,
  to: string,
  contentType: ImageType,
) {
  const res = await r2Fetch(env, to, {
    method: "PUT",
    headers: {
      "x-amz-copy-source": `/${env.R2_BUCKET}/${from}`,
      "x-amz-metadata-directive": "REPLACE",
      "Content-Type": contentType,
      "Cache-Control": "public, max-age=31536000, immutable", // keys are unique, so files never change
    },
  });
  if (!res.ok) throw new Error(`R2 copy failed: ${res.status}`);
}

// Deleting a missing object is not an error, so retrying a delete is always safe.
export async function deleteObject(env: R2Env, key: string) {
  const res = await r2Fetch(env, key, { method: "DELETE" });
  if (!res.ok && res.status !== 404)
    throw new Error(`R2 delete failed: ${res.status}`);
}

export { imageTypes };
