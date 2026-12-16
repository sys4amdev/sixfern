import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { and, asc, count, desc, eq } from "drizzle-orm";
import type { z } from "zod";
import {
  contactInputSchema,
  imagesQuerySchema,
  pageQuerySchema,
  publicImageSchema,
  publicProjectSchema,
  publicSettingsSchema,
} from "../../shared/schema";
import type { AppEnv } from "./auth";
import { images, projects, siteSettings, withDb } from "./db";
import { isEmailConfigured, sendContactEmail } from "./email";

// Validates data with a Zod schema or throws a 400 in the standard error shape.
// Exported so admin routes can reuse it in Phase 4.
export function parseOrThrow<S extends z.ZodType>(
  schema: S,
  data: unknown,
): z.infer<S> {
  const result = schema.safeParse(data);
  if (!result.success)
    throw new HTTPException(400, { message: "Invalid request." });
  return result.data;
}

export const publicRoutes = new Hono<AppEnv>();

// Short public cache for successful GETs; everything else is never cached.
publicRoutes.use("*", async (c, next) => {
  await next();
  const cacheable = c.req.method === "GET" && c.res.status === 200;
  c.header("Cache-Control", cacheable ? "public, max-age=60" : "no-store");
});

publicRoutes.get("/settings", async (c) => {
  const [row] = await withDb(c.env.DATABASE_URL, c.executionCtx, (db) =>
    db.select().from(siteSettings).limit(1),
  );
  if (!row) throw new HTTPException(404, { message: "Settings not found." });
  return c.json(publicSettingsSchema.parse(row)); // parse drops id, updatedAt, etc.
});

publicRoutes.get("/projects", async (c) => {
  const { page, pageSize } = parseOrThrow(pageQuerySchema, c.req.query());
  const where = eq(projects.isPublished, true);

  const [rows, [totals]] = await withDb(
    c.env.DATABASE_URL,
    c.executionCtx,
    (db) =>
      Promise.all([
        db
          .select()
          .from(projects)
          .where(where)
          .orderBy(
            desc(projects.isFeatured),
            asc(projects.displayOrder),
            desc(projects.createdAt),
          )
          .limit(pageSize)
          .offset((page - 1) * pageSize),
        db.select({ total: count() }).from(projects).where(where),
      ]),
  );

  return c.json({
    items: rows.map((r) => publicProjectSchema.parse(r)),
    page,
    pageSize,
    total: totals.total,
  });
});

publicRoutes.get("/images", async (c) => {
  const { page, pageSize, category } = parseOrThrow(
    imagesQuerySchema,
    c.req.query(),
  );
  // Only published images are ever returned: never drafts or archived ones.
  const published = eq(images.status, "published");
  const where = and(
    published,
    category ? eq(images.category, category) : undefined,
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
          .limit(pageSize)
          .offset((page - 1) * pageSize),
        db.select({ total: count() }).from(images).where(where),
        db
          .selectDistinct({ category: images.category })
          .from(images)
          .where(published)
          .orderBy(asc(images.category)),
      ]),
  );

  return c.json({
    items: rows.map((r) =>
      publicImageSchema.parse({ ...r, imageKey: r.r2Key }),
    ),
    categories: cats.map((r) => r.category),
    page,
    pageSize,
    total: totals.total,
  });
});

publicRoutes.post("/contact", async (c) => {
  const input = parseOrThrow(
    contactInputSchema,
    await c.req.json().catch(() => null),
  );

  // Honeypot: bots fill the hidden field. Pretend success and send nothing.
  if (input.website) return c.json({ ok: true });

  const { success } = await c.env.CONTACT_LIMITER.limit({
    key: c.req.header("CF-Connecting-IP") ?? "unknown",
  });
  if (!success) {
    throw new HTTPException(429, {
      message: "Too many messages. Please try again in a minute.",
    });
  }

  // Never fake success: say clearly when email is not set up.
  if (!isEmailConfigured(c.env)) {
    throw new HTTPException(503, {
      message:
        "The contact form is not available right now. Please email us directly.",
    });
  }

  try {
    await sendContactEmail(c.env, input);
  } catch (err) {
    console.error(err); // details stay in the logs, not in the response
    throw new HTTPException(502, {
      message: "Your message could not be sent. Please try again later.",
    });
  }
  return c.json({ ok: true });
});
