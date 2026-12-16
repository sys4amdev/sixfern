import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

// ---------- Tables ----------

// One row only: contact details shown on the public site.
export const siteSettings = pgTable("site_settings", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: text("email").notNull(),
  phone: text("phone").notNull(),
  location: text("location").notNull(),
  address: text("address"),
  socialLinks: jsonb("social_links")
    .$type<Record<string, string>>()
    .notNull()
    .default({}),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});

export const projects = pgTable(
  "projects",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    title: text("title").notNull(),
    slug: text("slug").notNull().unique(),
    description: text("description").notNull(),
    shortDescription: text("short_description").notNull(),
    imageKey: text("image_key"), // R2 object key, never a full URL
    completionPercentage: integer("completion_percentage").notNull().default(0),
    status: text("status").notNull().default("Planning"),
    isFeatured: boolean("is_featured").notNull().default(false),
    isPublished: boolean("is_published").notNull().default(false),
    displayOrder: integer("display_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    check(
      "projects_completion_range",
      sql`${t.completionPercentage} >= 0 AND ${t.completionPercentage} <= 100`,
    ),
    check(
      "projects_status_valid",
      sql`${t.status} IN ('Planning', 'In Progress', 'Completed', 'On Hold')`,
    ),
    index("projects_published_order_idx").on(t.isPublished, t.displayOrder),
    index("projects_status_idx").on(t.status),
  ],
);

export const images = pgTable(
  "images",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    title: text("title").notNull(),
    description: text("description"),
    prompt: text("prompt"),
    provider: text("provider"),
    model: text("model"),
    r2Key: text("r2_key").notNull().unique(),
    category: text("category").notNull(),
    altText: text("alt_text").notNull(),
    status: text("status").notNull().default("draft"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    check(
      "images_status_valid",
      sql`${t.status} IN ('draft', 'published', 'archived')`,
    ),
    index("images_status_idx").on(t.status),
    index("images_category_idx").on(t.category),
    index("images_created_at_idx").on(t.createdAt),
  ],
);

export const activityLogs = pgTable(
  "activity_logs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    clerkUserId: text("clerk_user_id").notNull(),
    action: text("action").notNull(),
    entityType: text("entity_type").notNull(),
    entityId: uuid("entity_id"),
    metadata: jsonb("metadata").$type<Record<string, unknown>>(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [index("activity_logs_created_at_idx").on(t.createdAt)],
);

const schema = { siteSettings, projects, images, activityLogs };

// ---------- Connection ----------

// A Worker must not share connections between requests, so each request makes its
// own client. postgres.js connects lazily, so creating one costs nothing until a query runs.
// prepare:false is required by Supabase's transaction pooler.
export function getDb(databaseUrl: string) {
  const client = postgres(databaseUrl, { prepare: false, max: 1 });
  return { db: drizzle({ client, schema }), close: () => client.end() };
}

export type Db = ReturnType<typeof getDb>["db"];

// Runs fn with a per-request database client, then closes it after the response is sent.
export async function withDb<T>(
  databaseUrl: string,
  ctx: { waitUntil(promise: Promise<unknown>): void },
  fn: (db: Db) => Promise<T>,
): Promise<T> {
  const { db, close } = getDb(databaseUrl);
  try {
    return await fn(db);
  } finally {
    ctx.waitUntil(close());
  }
}

export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

// Called inside the same transaction as the write, so a change and its log entry
// either both happen or neither does. Never put secrets in metadata.
export async function logActivity(
  tx: Tx,
  userId: string,
  action: string,
  entityType: string,
  entityId: string | null,
  metadata?: Record<string, unknown>,
) {
  await tx
    .insert(activityLogs)
    .values({
      clerkUserId: userId,
      action,
      entityType,
      entityId,
      metadata: metadata ?? null,
    });
}
