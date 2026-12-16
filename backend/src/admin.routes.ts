import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { asc, count, desc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import {
  activityPageSchema,
  adminProjectSchema,
  dashboardSchema,
  pageQuerySchema,
  projectCreateSchema,
  projectStatusSchema,
  projectUpdateSchema,
  publicSettingsSchema,
  settingsUpdateSchema,
  type ProjectStatus,
} from "../../shared/schema";
import { requireAdmin, type AppEnv } from "./auth";
import {
  activityLogs,
  images,
  projects,
  siteSettings,
  withDb,
  type Db,
} from "./db";
import { parseOrThrow } from "./public.routes";

export const adminRoutes = new Hono<AppEnv>();

// Every route in this file requires a signed-in admin.
adminRoutes.use("*", requireAdmin);

const idSchema = z.string().uuid();

// ---------- Project status and percentage rule (the single source of truth) ----------
// - 100% means Completed, and Completed requires 100%.
// - Planning cannot be above 0%.
// - If only the percentage is given, the status follows it.
// - If only the status is given as Completed, the percentage becomes 100.
// - Conflicting explicit values are rejected with a 400.
export function resolveProjectState(
  input: { status?: ProjectStatus; completionPercentage?: number },
  current: { status: ProjectStatus; completionPercentage: number } = {
    status: "Planning",
    completionPercentage: 0,
  },
): { status: ProjectStatus; completionPercentage: number } {
  let status = input.status ?? current.status;
  let pct = input.completionPercentage ?? current.completionPercentage;

  if (input.completionPercentage !== undefined && input.status === undefined) {
    if (pct === 100) status = "Completed";
    else if (status === "Completed")
      status = pct > 0 ? "In Progress" : "Planning";
    else if (status === "Planning" && pct > 0) status = "In Progress";
  } else if (
    input.status === "Completed" &&
    input.completionPercentage === undefined
  ) {
    pct = 100;
  }

  if ((status === "Completed") !== (pct === 100)) {
    throw new HTTPException(400, {
      message: "Completed projects must be at 100%, and 100% means Completed.",
    });
  }
  if (status === "Planning" && pct > 0) {
    throw new HTTPException(400, {
      message: "A project in Planning cannot be above 0%.",
    });
  }
  return { status, completionPercentage: pct };
}

// ---------- Helpers ----------

const iso = (d: Date) => d.toISOString();

const toAdminProject = (r: typeof projects.$inferSelect) =>
  adminProjectSchema.parse({
    ...r,
    createdAt: iso(r.createdAt),
    updatedAt: iso(r.updatedAt),
  });

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

// Called inside the same transaction as the write, so a change and its log entry
// either both happen or neither does. Never put secrets in metadata.
async function logActivity(
  tx: Tx,
  userId: string,
  action: string,
  entityType: string,
  entityId: string | null,
  metadata?: Record<string, unknown>,
) {
  await tx.insert(activityLogs).values({
    clerkUserId: userId,
    action,
    entityType,
    entityId,
    metadata: metadata ?? null,
  });
}

function isUniqueViolation(err: unknown): boolean {
  const e = err as { code?: string; cause?: { code?: string } };
  return e?.code === "23505" || e?.cause?.code === "23505";
}

async function mapSlugConflict<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (err) {
    if (isUniqueViolation(err)) {
      throw new HTTPException(409, {
        message: "That slug is already used by another project.",
      });
    }
    throw err;
  }
}

// ---------- Dashboard and activity ----------

adminRoutes.get("/dashboard", async (c) => {
  const [imageStats, projectStats, recentImages, recentProjects] = await withDb(
    c.env.DATABASE_URL,
    c.executionCtx,
    (db) =>
      Promise.all([
        db
          .select({
            total: count(),
            published:
              sql<number>`count(*) filter (where ${images.status} = 'published')`.mapWith(
                Number,
              ),
            draft:
              sql<number>`count(*) filter (where ${images.status} = 'draft')`.mapWith(
                Number,
              ),
          })
          .from(images),
        db
          .select({
            total: count(),
            completed:
              sql<number>`count(*) filter (where ${projects.status} = 'Completed')`.mapWith(
                Number,
              ),
            inProgress:
              sql<number>`count(*) filter (where ${projects.status} = 'In Progress')`.mapWith(
                Number,
              ),
          })
          .from(projects),
        db
          .select({
            id: images.id,
            title: images.title,
            status: images.status,
            createdAt: images.createdAt,
          })
          .from(images)
          .orderBy(desc(images.createdAt))
          .limit(5),
        db
          .select({
            id: projects.id,
            title: projects.title,
            status: projects.status,
            completionPercentage: projects.completionPercentage,
            createdAt: projects.createdAt,
          })
          .from(projects)
          .orderBy(desc(projects.createdAt))
          .limit(5),
      ]),
  );

  return c.json(
    dashboardSchema.parse({
      images: imageStats[0],
      projects: projectStats[0],
      recentImages: recentImages.map((r) => ({
        ...r,
        createdAt: iso(r.createdAt),
      })),
      recentProjects: recentProjects.map((r) => ({
        ...r,
        createdAt: iso(r.createdAt),
      })),
    }),
  );
});

adminRoutes.get("/activity", async (c) => {
  const { page, pageSize } = parseOrThrow(pageQuerySchema, c.req.query());
  const [rows, [totals]] = await withDb(
    c.env.DATABASE_URL,
    c.executionCtx,
    (db) =>
      Promise.all([
        db
          .select()
          .from(activityLogs)
          .orderBy(desc(activityLogs.createdAt))
          .limit(pageSize)
          .offset((page - 1) * pageSize),
        db.select({ total: count() }).from(activityLogs),
      ]),
  );
  return c.json(
    activityPageSchema.parse({
      items: rows.map((r) => ({ ...r, createdAt: iso(r.createdAt) })),
      page,
      pageSize,
      total: totals.total,
    }),
  );
});

// ---------- Settings ----------

adminRoutes.get("/settings", async (c) => {
  const [row] = await withDb(c.env.DATABASE_URL, c.executionCtx, (db) =>
    db.select().from(siteSettings).limit(1),
  );
  if (!row) throw new HTTPException(404, { message: "Settings not found." });
  return c.json(publicSettingsSchema.parse(row));
});

adminRoutes.patch("/settings", async (c) => {
  const input = parseOrThrow(
    settingsUpdateSchema,
    await c.req.json().catch(() => null),
  );
  const userId = c.get("userId");

  const row = await withDb(c.env.DATABASE_URL, c.executionCtx, (db) =>
    db.transaction(async (tx) => {
      const [current] = await tx
        .select({ id: siteSettings.id })
        .from(siteSettings)
        .limit(1);
      if (!current)
        throw new HTTPException(404, { message: "Settings not found." });
      const [updated] = await tx
        .update(siteSettings)
        .set(input)
        .where(eq(siteSettings.id, current.id))
        .returning();
      await logActivity(tx, userId, "settings.update", "settings", updated.id, {
        fields: Object.keys(input),
      });
      return updated;
    }),
  );
  return c.json(publicSettingsSchema.parse(row));
});

// ---------- Projects ----------

adminRoutes.get("/projects", async (c) => {
  const { page, pageSize } = parseOrThrow(pageQuerySchema, c.req.query());
  const [rows, [totals]] = await withDb(
    c.env.DATABASE_URL,
    c.executionCtx,
    (db) =>
      Promise.all([
        db
          .select()
          .from(projects)
          .orderBy(asc(projects.displayOrder), desc(projects.createdAt))
          .limit(pageSize)
          .offset((page - 1) * pageSize),
        db.select({ total: count() }).from(projects),
      ]),
  );
  return c.json({
    items: rows.map(toAdminProject),
    page,
    pageSize,
    total: totals.total,
  });
});

adminRoutes.post("/projects", async (c) => {
  const input = parseOrThrow(
    projectCreateSchema,
    await c.req.json().catch(() => null),
  );
  const { status, completionPercentage } = resolveProjectState(input);
  const userId = c.get("userId");

  const row = await mapSlugConflict(() =>
    withDb(c.env.DATABASE_URL, c.executionCtx, (db) =>
      db.transaction(async (tx) => {
        const [created] = await tx
          .insert(projects)
          .values({ ...input, status, completionPercentage })
          .returning();
        await logActivity(tx, userId, "project.create", "project", created.id, {
          title: created.title,
          slug: created.slug,
        });
        return created;
      }),
    ),
  );
  return c.json(toAdminProject(row), 201);
});

adminRoutes.patch("/projects/:id", async (c) => {
  const id = parseOrThrow(idSchema, c.req.param("id"));
  const input = parseOrThrow(
    projectUpdateSchema,
    await c.req.json().catch(() => null),
  );
  const userId = c.get("userId");

  const row = await mapSlugConflict(() =>
    withDb(c.env.DATABASE_URL, c.executionCtx, (db) =>
      db.transaction(async (tx) => {
        const [current] = await tx
          .select()
          .from(projects)
          .where(eq(projects.id, id))
          .limit(1);
        if (!current)
          throw new HTTPException(404, { message: "Project not found." });

        const { status, completionPercentage } = resolveProjectState(input, {
          status: projectStatusSchema.parse(current.status),
          completionPercentage: current.completionPercentage,
        });
        const [updated] = await tx
          .update(projects)
          .set({ ...input, status, completionPercentage })
          .where(eq(projects.id, id))
          .returning();
        await logActivity(tx, userId, "project.update", "project", id, {
          title: updated.title,
          fields: Object.keys(input),
        });
        return updated;
      }),
    ),
  );
  return c.json(toAdminProject(row));
});

adminRoutes.delete("/projects/:id", async (c) => {
  const id = parseOrThrow(idSchema, c.req.param("id"));
  const userId = c.get("userId");

  await withDb(c.env.DATABASE_URL, c.executionCtx, (db) =>
    db.transaction(async (tx) => {
      const [deleted] = await tx
        .delete(projects)
        .where(eq(projects.id, id))
        .returning();
      if (!deleted)
        throw new HTTPException(404, { message: "Project not found." });
      await logActivity(tx, userId, "project.delete", "project", id, {
        title: deleted.title,
        slug: deleted.slug,
      });
    }),
  );
  return c.json({ ok: true });
});
