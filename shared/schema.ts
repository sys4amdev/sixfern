// The only module shared by frontend and backend: Zod schemas and inferred types.
import { z } from "zod";

export const healthResponseSchema = z.object({
  ok: z.literal(true),
  service: z.string(),
  time: z.string(),
});
export type HealthResponse = z.infer<typeof healthResponseSchema>;

// Every API error uses this shape.
export const apiErrorSchema = z.object({
  error: z.object({ code: z.string(), message: z.string() }),
});
export type ApiError = z.infer<typeof apiErrorSchema>;

// Response of the temporary GET /api/admin/me route (Phase 2).
export const meResponseSchema = z.object({
  userId: z.string(),
  siteSettingsRows: z.number(),
});
export type MeResponse = z.infer<typeof meResponseSchema>;

// ---------- Public API (Phase 3) ----------

export const projectStatusSchema = z.enum([
  "Planning",
  "In Progress",
  "Completed",
  "On Hold",
]);

export const publicSettingsSchema = z.object({
  email: z.string(),
  phone: z.string(),
  location: z.string(),
  address: z.string().nullable(),
  socialLinks: z.record(z.string(), z.string()),
});
export type PublicSettings = z.infer<typeof publicSettingsSchema>;

export const publicProjectSchema = z.object({
  id: z.string(),
  title: z.string(),
  slug: z.string(),
  shortDescription: z.string(),
  description: z.string(),
  imageKey: z.string().nullable(),
  completionPercentage: z.number(),
  status: projectStatusSchema,
  isFeatured: z.boolean(),
});
export type PublicProject = z.infer<typeof publicProjectSchema>;

export const publicImageSchema = z.object({
  id: z.string(),
  title: z.string(),
  description: z.string().nullable(),
  imageKey: z.string(), // R2 object key; the frontend builds the URL from it
  category: z.string(),
  altText: z.string(),
});
export type PublicImage = z.infer<typeof publicImageSchema>;

const pageInfo = { page: z.number(), pageSize: z.number(), total: z.number() };
export const projectsPageSchema = z.object({
  items: z.array(publicProjectSchema),
  ...pageInfo,
});
export const imagesPageSchema = z.object({
  items: z.array(publicImageSchema),
  categories: z.array(z.string()), // all categories that have published images
  ...pageInfo,
});
export type ProjectsPage = z.infer<typeof projectsPageSchema>;
export type ImagesPage = z.infer<typeof imagesPageSchema>;

export const pageQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(60).default(24),
});
export const imagesQuerySchema = pageQuerySchema.extend({
  category: z.string().min(1).max(50).optional(),
});

export const contactInputSchema = z.object({
  name: z.string().trim().min(1, "Please enter your name").max(100),
  email: z.string().trim().email("Please enter a valid email").max(200),
  subject: z
    .string()
    .trim()
    .min(1, "Please enter a subject")
    .max(150)
    .regex(/^[^\r\n]*$/, "No line breaks in the subject"),
  message: z
    .string()
    .trim()
    .min(10, "Please write at least 10 characters")
    .max(5000),
  website: z.string().max(200).optional(), // honeypot: real people leave it empty
});
export type ContactInput = z.infer<typeof contactInputSchema>;
