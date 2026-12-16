import { describe, expect, it } from "vitest";
import {
  MAX_IMAGE_BYTES,
  completeUploadSchema,
  uploadRequestSchema,
} from "../../shared/schema";
import {
  detectImageType,
  newPendingKey,
  pendingToFinalKey,
  presignUpload,
  typeForKey,
} from "../src/r2";

const uuid = "123e4567-e89b-42d3-a456-426614174000";

describe("object keys", () => {
  it("creates unique, safe pending keys with the right extension", () => {
    const a = newPendingKey("image/png");
    expect(a).toMatch(/^pending\/[0-9a-f-]{36}\.png$/);
    expect(a).not.toBe(newPendingKey("image/png"));
    expect(newPendingKey("image/jpeg")).toMatch(/\.jpg$/);
    expect(newPendingKey("image/webp")).toMatch(/\.webp$/);
  });

  it("maps pending keys to final keys and rejects anything else", () => {
    expect(pendingToFinalKey(`pending/${uuid}.png`)).toBe(`images/${uuid}.png`);
    const bad = [
      `images/${uuid}.png`,
      `pending/${uuid}.svg`,
      `pending/../${uuid}.png`,
      `pending/${uuid}.png/x`,
      "pending/evil.png",
      "",
    ];
    for (const key of bad) expect(pendingToFinalKey(key)).toBeNull();
  });

  it("reads the type from the extension", () => {
    expect(typeForKey(`images/${uuid}.jpg`)).toBe("image/jpeg");
    expect(typeForKey(`images/${uuid}.exe`)).toBeNull();
  });
});

describe("detectImageType", () => {
  it("recognises JPEG, PNG and WebP by their first bytes", () => {
    expect(
      detectImageType(new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0])),
    ).toBe("image/jpeg");
    expect(
      detectImageType(
        new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      ),
    ).toBe("image/png");
    expect(
      detectImageType(
        new Uint8Array([
          0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50,
        ]),
      ),
    ).toBe("image/webp");
  });

  it("rejects other content such as SVG or text", () => {
    expect(
      detectImageType(
        new TextEncoder().encode("<svg xmlns='http://www.w3.org/2000/svg'/>"),
      ),
    ).toBeNull();
    expect(detectImageType(new Uint8Array([]))).toBeNull();
  });
});

describe("presignUpload", () => {
  it("returns a signed, expiring PUT link for the exact key", async () => {
    const env = {
      R2_ACCOUNT_ID: "acct",
      R2_ACCESS_KEY_ID: "AKID",
      R2_SECRET_ACCESS_KEY: "secret",
      R2_BUCKET: "bucket",
    };
    const url = new URL(await presignUpload(env, `pending/${uuid}.png`));
    expect(url.host).toBe("acct.r2.cloudflarestorage.com");
    expect(url.pathname).toBe(`/bucket/pending/${uuid}.png`);
    expect(url.searchParams.get("X-Amz-Expires")).toBe("600");
    expect(url.searchParams.get("X-Amz-Signature")).toBeTruthy();
  });
});

describe("upload schemas", () => {
  it("rejects SVG and oversized files", () => {
    expect(
      uploadRequestSchema.safeParse({ contentType: "image/svg+xml", size: 10 })
        .success,
    ).toBe(false);
    expect(
      uploadRequestSchema.safeParse({
        contentType: "image/png",
        size: MAX_IMAGE_BYTES + 1,
      }).success,
    ).toBe(false);
    expect(
      uploadRequestSchema.safeParse({ contentType: "image/png", size: 1000 })
        .success,
    ).toBe(true);
  });

  it("accepts a new-image payload and a replace payload, but not an incomplete one", () => {
    const key = `pending/${uuid}.png`;
    expect(
      completeUploadSchema.safeParse({ key, replaceImageId: uuid }).success,
    ).toBe(true);
    expect(
      completeUploadSchema.safeParse({
        key,
        title: "T",
        category: "c",
        altText: "a",
        description: null,
      }).success,
    ).toBe(true);
    expect(
      completeUploadSchema.safeParse({ key, title: "T", category: "c" })
        .success,
    ).toBe(false);
  });
});
