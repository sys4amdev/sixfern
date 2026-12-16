import { Hono } from "hono";
import { count } from "drizzle-orm";
import { meResponseSchema } from "../../shared/schema";
import { requireAdmin, type AppEnv } from "./auth";
import { getDb, siteSettings } from "./db";

export const adminRoutes = new Hono<AppEnv>();

// Every route in this file requires a signed-in admin.
adminRoutes.use("*", requireAdmin);

// Temporary Phase 2 route: proves auth and database wiring together.
// It is replaced by the real admin endpoints in Phase 4.
adminRoutes.get("/me", async (c) => {
  const { db, close } = getDb(c.env.DATABASE_URL);
  try {
    const [row] = await db.select({ n: count() }).from(siteSettings);
    return c.json(
      meResponseSchema.parse({
        userId: c.get("userId"),
        siteSettingsRows: row.n,
      }),
    );
  } finally {
    c.executionCtx.waitUntil(close());
  }
});
