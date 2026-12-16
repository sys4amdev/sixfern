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
