import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { and, asc, count, desc, eq, ilike, or } from "drizzle-orm";
import { z } from "zod";
import {
  MAX_IMAGE_BYTES,
  adminImageSchema,
  adminImagesPageSchema,
  adminImagesQuerySchema,
  completeUploadSchema,
  imageUpdateSchema,
  uploadRequestSchema,
  uploadUrlResponseSchema,
  aiProvidersSchema,
  generateRequestSchema,
  generateResponseSchema,
} from "../../shared/schema";
import type { AppEnv } from "./auth";
import { images, logActivity, withDb } from "./db";
import { parseOrThrow } from "./public.routes";
import {
  UPLOAD_URL_TTL,
  copyObject,
  deleteObject,
  inspectObject,
  isR2Configured,
  newPendingKey,
  pendingToFinalKey,
  presignUpload,
  typeForKey,
  detectImageType,
} from "./r2";
import { ProviderError, providers, type GeneratedImage } from "./ai";

// Mounted under /api/admin/images; the admin check is applied by admin.routes.ts.
export const imageRoutes = new Hono<AppEnv>();

const idSchema = z.uuid();
const iso = (d: Date) => d.toISOString();

const toAdminImage = (r: typeof images.$inferSelect) =>
  adminImageSchema.parse({
    ...r,
    imageKey: r.r2Key,
    createdAt: iso(r.createdAt),
    updatedAt: iso(r.updatedAt),
  });

function requireR2(env: AppEnv["Bindings"]) {
  if (!isR2Configured(env))
    throw new HTTPException(503, {
      message: "Image storage is not configured.",
    });
}

// Any storage failure becomes a clear 502; the details stay in the logs.
async function storage<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (err) {
    console.error(err);
    throw new HTTPException(502, {
      message: "Image storage is temporarily unavailable. Please try again.",
    });
  }
}

async function issueUpload(env: AppEnv["Bindings"], body: unknown) {
  requireR2(env);
  const { contentType } = parseOrThrow(uploadRequestSchema, body);
  const key = newPendingKey(contentType);
  const uploadUrl = await storage(() => presignUpload(env, key));
  return uploadUrlResponseSchema.parse({
    uploadUrl,
    key,
    expiresIn: UPLOAD_URL_TTL,
  });
}

// ---------- List with search and filters ----------

imageRoutes.get("/", async (c) => {
  const q = parseOrThrow(adminImagesQuerySchema, c.req.query());
  const term = q.search?.trim();
  const like = term ? `%${term.replace(/[\\%_]/g, "\\$&")}%` : null; // escape LIKE wildcards
  const where = and(
    q.status ? eq(images.status, q.status) : undefined,
    q.category ? eq(images.category, q.category) : undefined,
    like
      ? or(ilike(images.title, like), ilike(images.description, like))
      : undefined,
  );

  const [rows, [totals], cats] = await withDb(
    c.env.DATABASE_URL,
    c.executionCtx,
    (db) =>
      Promise.all([
        db
          .select()
          .from(images)
          .where(where)
          .orderBy(desc(images.createdAt))
          .limit(q.pageSize)
          .offset((q.page - 1) * q.pageSize),
        db.select({ total: count() }).from(images).where(where),
        db
          .selectDistinct({ category: images.category })
          .from(images)
          .orderBy(asc(images.category)),
      ]),
  );
  return c.json(
    adminImagesPageSchema.parse({
      items: rows.map(toAdminImage),
      categories: cats.map((r) => r.category),
      page: q.page,
      pageSize: q.pageSize,
      total: totals.total,
    }),
  );
});

// ---------- Upload flow ----------

imageRoutes.post("/upload-url", async (c) =>
  c.json(await issueUpload(c.env, await c.req.json().catch(() => null))),
);

imageRoutes.post("/:id/replace-url", async (c) => {
  const id = parseOrThrow(idSchema, c.req.param("id"));
  const [row] = await withDb(c.env.DATABASE_URL, c.executionCtx, (db) =>
    db.select({ id: images.id }).from(images).where(eq(images.id, id)).limit(1),
  );
  if (!row) throw new HTTPException(404, { message: "Image not found." });
  return c.json(await issueUpload(c.env, await c.req.json().catch(() => null)));
});

imageRoutes.post("/complete-upload", async (c) => {
  requireR2(c.env);
  const input = parseOrThrow(
    completeUploadSchema,
    await c.req.json().catch(() => null),
  );
  const userId = c.get("userId");
  const finalKey = pendingToFinalKey(input.key);
  if (!finalKey) throw new HTTPException(400, { message: "Invalid upload." });

  // 1. Never trust the browser: check the stored object itself.
  const info = await storage(() => inspectObject(c.env, input.key));
  if (!info)
    throw new HTTPException(400, {
      message: "Upload not found. Please try again.",
    });
  const expected = typeForKey(input.key);
  if (
    info.size < 1 ||
    info.size > MAX_IMAGE_BYTES ||
    !info.detectedType ||
    info.detectedType !== expected
  ) {
    await deleteObject(c.env, input.key).catch(() => {}); // remove the rejected upload
    throw new HTTPException(400, {
      message:
        "That file is not a valid image. Use JPEG, PNG or WebP up to 10 MB.",
    });
  }

  // 2. Move it from pending/ to its permanent key.
  await storage(() =>
    copyObject(c.env, input.key, finalKey, info.detectedType!),
  );
  await deleteObject(c.env, input.key).catch(() => {}); // the lifecycle rule removes any leftover

  // 3. Save the record. If this fails, remove the permanent object again.
  let result: { row: typeof images.$inferSelect; oldKey: string | null };
  try {
    result = await withDb(c.env.DATABASE_URL, c.executionCtx, (db) =>
      db.transaction(async (tx) => {
        if ("replaceImageId" in input) {
          const [existing] = await tx
            .select({ r2Key: images.r2Key })
            .from(images)
            .where(eq(images.id, input.replaceImageId));

          if (!existing) {
            throw new Error("Image to replace not found.");
          }

          const [row] = await tx
            .update(images)
            .set({ r2Key: finalKey })
            .where(eq(images.id, input.replaceImageId))
            .returning();

          await logActivity(tx, userId, "image.replace", "image", row.id, {
            title: row.title,
            status: row.status,
          });
          return { row, oldKey: existing.r2Key };
        }
        const [row] = await tx
          .insert(images)
          .values({
            title: input.title,
            description: input.description,
            category: input.category,
            altText: input.altText,
            status: input.status,
            prompt: input.prompt ?? null,
            provider: input.provider ?? null,
            model: input.model ?? null,
            r2Key: finalKey,
          })
          .returning();
        await logActivity(tx, userId, "image.upload", "image", row.id, {
          title: row.title,
          status: row.status,
          ...(row.provider ? { provider: row.provider, model: row.model } : {}),
        });
        return { row, oldKey: null };
      }),
    );
  } catch (err) {
    await deleteObject(c.env, finalKey).catch(() => {});
    throw err;
  }

  // 4. Replace only: remove the old file. If that fails, record the leftover key in the activity log.
  if (result.oldKey) {
    const oldKey = result.oldKey;
    try {
      await deleteObject(c.env, oldKey);
    } catch (err) {
      console.error(err);
      await withDb(c.env.DATABASE_URL, c.executionCtx, (db) =>
        db.transaction((tx) =>
          logActivity(
            tx,
            userId,
            "image.orphan_object",
            "image",
            result.row.id,
            { key: oldKey },
          ),
        ),
      ).catch(() => {});
    }
  }
  return c.json(
    toAdminImage(result.row),
    "replaceImageId" in input ? 200 : 201,
  );
});

// ---------- Edit, publish, unpublish, archive ----------

imageRoutes.patch("/:id", async (c) => {
  const id = parseOrThrow(idSchema, c.req.param("id"));
  const input = parseOrThrow(
    imageUpdateSchema,
    await c.req.json().catch(() => null),
  );
  const userId = c.get("userId");

  const row = await withDb(c.env.DATABASE_URL, c.executionCtx, (db) =>
    db.transaction(async (tx) => {
      const [updated] = await tx
        .update(images)
        .set(input)
        .where(eq(images.id, id))
        .returning();
      if (!updated)
        throw new HTTPException(404, { message: "Image not found." });
      await logActivity(tx, userId, "image.update", "image", id, {
        title: updated.title,
        fields: Object.keys(input),
      });
      return updated;
    }),
  );
  return c.json(toAdminImage(row));
});

// ---------- Delete with cleanup ----------

imageRoutes.delete("/:id", async (c) => {
  requireR2(c.env);
  const id = parseOrThrow(idSchema, c.req.param("id"));
  const userId = c.get("userId");

  const [row] = await withDb(c.env.DATABASE_URL, c.executionCtx, (db) =>
    db.select().from(images).where(eq(images.id, id)).limit(1),
  );
  if (!row) throw new HTTPException(404, { message: "Image not found." });

  // 1. Delete the stored file. If this fails, the record stays and you get a clear error.
  await storage(() => deleteObject(c.env, row.r2Key));

  // 2. Delete the record and log it together. If this fails, a retry is safe.
  await withDb(c.env.DATABASE_URL, c.executionCtx, (db) =>
    db.transaction(async (tx) => {
      await tx.delete(images).where(eq(images.id, id));
      await logActivity(tx, userId, "image.delete", "image", id, {
        title: row.title,
      });
    }),
  );
  return c.json({ ok: true });
});

// ---------- AI generation (mounted at /api/admin/ai) ----------

export const aiRoutes = new Hono<AppEnv>();

// Lets the UI show which providers and models exist and whether each is configured.
aiRoutes.get("/providers", (c) =>
  c.json(
    aiProvidersSchema.parse(
      providers.map((p) => ({
        id: p.id,
        label: p.label,
        configured: p.isConfigured(c.env),
        models: p.models,
      })),
    ),
  ),
);

// Checks the first bytes of the base64 data to make sure it really is an image.
function detectBase64Image(b64: string) {
  try {
    const head = atob(b64.slice(0, 24));
    return detectImageType(Uint8Array.from(head, (ch) => ch.charCodeAt(0)));
  } catch {
    return null;
  }
}

aiRoutes.post("/generate", async (c) => {
  const input = parseOrThrow(
    generateRequestSchema,
    await c.req.json().catch(() => null),
  );

  const provider = providers.find((p) => p.id === input.provider);
  if (!provider || !provider.models.some((m) => m.id === input.model)) {
    throw new HTTPException(400, { message: "Unknown provider or model." });
  }
  // Never fake an image: say clearly when the provider is not set up.
  if (!provider.isConfigured(c.env)) {
    throw new HTTPException(503, {
      message: `${provider.label} is not configured on the server. You can still upload images manually.`,
    });
  }
  const { success } = await c.env.AI_LIMITER.limit({ key: c.get("userId") });
  if (!success) {
    throw new HTTPException(429, {
      message: "Too many generations. Please wait a minute and try again.",
    });
  }

  let image: GeneratedImage;
  try {
    image = await provider.generate(
      c.env,
      input.prompt,
      input.model,
      input.size,
    );
  } catch (err) {
    if (err instanceof ProviderError)
      throw new HTTPException(err.status, { message: err.message });
    throw err;
  }

  const detected = detectBase64Image(image.imageBase64);
  if (!detected) {
    throw new HTTPException(502, {
      message: "The AI provider returned something that is not an image.",
    });
  }
  // Nothing is stored here: the image is only saved when the admin clicks Save.
  return c.json(
    generateResponseSchema.parse({
      imageBase64: image.imageBase64,
      contentType: detected,
      provider: provider.id,
      model: input.model,
    }),
  );
});
