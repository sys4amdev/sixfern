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

// ---------- Admin API (Phase 4) ----------

export type ProjectStatus = z.infer<typeof projectStatusSchema>;

export const httpsUrlSchema = z
  .string()
  .trim()
  .url("Enter a full link starting with https://")
  .max(300)
  .refine((u) => u.startsWith("https://"), "Links must start with https://");

export const settingsInputSchema = z.object({
  email: z.string().trim().email("Enter a valid email").max(200),
  phone: z.string().trim().max(50),
  location: z.string().trim().max(200),
  address: z.string().trim().max(500).nullable(),
  socialLinks: z.record(z.string().min(1).max(30), httpsUrlSchema),
});
export type SettingsInput = z.infer<typeof settingsInputSchema>;
export const settingsUpdateSchema = settingsInputSchema
  .partial()
  .refine((o) => Object.keys(o).length > 0, "No fields to update");

export const projectInputSchema = z.object({
  title: z.string().trim().min(1, "Enter a title").max(120),
  slug: z
    .string()
    .trim()
    .min(1, "Enter a slug")
    .max(80)
    .regex(
      /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
      "Lowercase letters, numbers and single hyphens only",
    ),
  shortDescription: z
    .string()
    .trim()
    .min(1, "Enter a short description")
    .max(200),
  description: z.string().trim().min(1, "Enter a description").max(5000),
  imageKey: z.string().max(300).nullable(),
  completionPercentage: z.number().int("Whole numbers only").min(0).max(100),
  status: projectStatusSchema,
  isFeatured: z.boolean(),
  isPublished: z.boolean(),
  displayOrder: z.number().int("Whole numbers only").min(0).max(100000),
});
export type ProjectInput = z.infer<typeof projectInputSchema>;

// Create: only the four content fields are required; the rest have defaults.
export const projectCreateSchema = projectInputSchema.partial({
  imageKey: true,
  completionPercentage: true,
  status: true,
  isFeatured: true,
  isPublished: true,
  displayOrder: true,
});
export type ProjectCreate = z.infer<typeof projectCreateSchema>;

export const projectUpdateSchema = projectInputSchema
  .partial()
  .refine((o) => Object.keys(o).length > 0, "No fields to update");
export type ProjectUpdate = z.infer<typeof projectUpdateSchema>;

export const adminProjectSchema = publicProjectSchema.extend({
  isPublished: z.boolean(),
  displayOrder: z.number(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type AdminProject = z.infer<typeof adminProjectSchema>;
export const adminProjectsPageSchema = z.object({
  items: z.array(adminProjectSchema),
  ...pageInfo,
});
export type AdminProjectsPage = z.infer<typeof adminProjectsPageSchema>;

export const dashboardSchema = z.object({
  images: z.object({
    total: z.number(),
    published: z.number(),
    draft: z.number(),
  }),
  projects: z.object({
    total: z.number(),
    completed: z.number(),
    inProgress: z.number(),
  }),
  recentImages: z.array(
    z.object({
      id: z.string(),
      title: z.string(),
      status: z.string(),
      createdAt: z.string(),
    }),
  ),
  recentProjects: z.array(
    z.object({
      id: z.string(),
      title: z.string(),
      status: z.string(),
      completionPercentage: z.number(),
      createdAt: z.string(),
    }),
  ),
});
export type DashboardData = z.infer<typeof dashboardSchema>;

export const activityItemSchema = z.object({
  id: z.string(),
  clerkUserId: z.string(),
  action: z.string(),
  entityType: z.string(),
  entityId: z.string().nullable(),
  metadata: z.record(z.string(), z.unknown()).nullable(),
  createdAt: z.string(),
});
export const activityPageSchema = z.object({
  items: z.array(activityItemSchema),
  ...pageInfo,
});
export type ActivityPage = z.infer<typeof activityPageSchema>;

// ---------- Image management (Phase 5) ----------

// Shared by the browser (early validation) and the API (the real check).
export const imageTypes = ["image/jpeg", "image/png", "image/webp"] as const;
export type ImageType = (typeof imageTypes)[number];
export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

export const imageStatusSchema = z.enum(["draft", "published", "archived"]);
export type ImageStatus = z.infer<typeof imageStatusSchema>;

export const imageMetaSchema = z.object({
  title: z.string().trim().min(1, "Enter a title").max(120),
  description: z.string().trim().max(1000).nullable(),
  category: z.string().trim().min(1, "Enter a category").max(50),
  altText: z
    .string()
    .trim()
    .min(1, "Describe the image for screen readers")
    .max(250),
});

export const uploadRequestSchema = z.object({
  contentType: z.enum(imageTypes),
  size: z.number().int().min(1).max(MAX_IMAGE_BYTES),
});
export const uploadUrlResponseSchema = z.object({
  uploadUrl: z.string().url(),
  key: z.string(),
  expiresIn: z.number(),
});

const newImageSchema = imageMetaSchema.extend({
  key: z.string().max(200),
  status: z.enum(["draft", "published"]).default("draft"),
  // Set only for AI-generated images.
  prompt: z.string().trim().max(4000).nullable().optional(),
  provider: z.string().max(30).nullable().optional(),
  model: z.string().max(60).nullable().optional(),
});

const replaceImageSchema = z.object({
  key: z.string().max(200),
  replaceImageId: z.string().uuid(),
});
// Either a new image (with metadata) or a replacement file for an existing image.
export const completeUploadSchema = z.union([
  replaceImageSchema,
  newImageSchema,
]);

export const imageUpdateSchema = imageMetaSchema
  .extend({ status: imageStatusSchema })
  .partial()
  .refine((o) => Object.keys(o).length > 0, "No fields to update");
export type ImageUpdate = z.infer<typeof imageUpdateSchema>;

export const adminImageSchema = publicImageSchema.extend({
  prompt: z.string().nullable(),
  provider: z.string().nullable(),
  model: z.string().nullable(),
  status: imageStatusSchema,
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type AdminImage = z.infer<typeof adminImageSchema>;
export const adminImagesPageSchema = z.object({
  items: z.array(adminImageSchema),
  categories: z.array(z.string()),
  ...pageInfo,
});
export type AdminImagesPage = z.infer<typeof adminImagesPageSchema>;

export const adminImagesQuerySchema = pageQuerySchema.extend({
  search: z.string().max(100).optional(),
  category: z.string().min(1).max(50).optional(),
  status: imageStatusSchema.optional(),
});

// ---------- AI generation (Phase 6) ----------

export const imageSizeSchema = z.enum(["square", "landscape", "portrait"]);

export const generateRequestSchema = z.object({
  provider: z.string().min(1).max(30),
  model: z.string().min(1).max(60),
  prompt: z.string().trim().min(3, "Describe the image you want").max(4000),
  size: imageSizeSchema.default("landscape"),
});
export type GenerateRequest = z.infer<typeof generateRequestSchema>;

export const generateResponseSchema = z.object({
  imageBase64: z.string(),
  contentType: z.enum(imageTypes),
  provider: z.string(),
  model: z.string(),
});
export type GenerateResponse = z.infer<typeof generateResponseSchema>;

export const aiProvidersSchema = z.array(
  z.object({
    id: z.string(),
    label: z.string(),
    configured: z.boolean(), // never includes any key
    models: z.array(z.object({ id: z.string(), label: z.string() })),
  }),
);
export type AiProvider = z.infer<typeof aiProvidersSchema>[number];
