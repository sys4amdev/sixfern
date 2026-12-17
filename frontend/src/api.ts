import {
  activityPageSchema,
  adminProjectSchema,
  adminProjectsPageSchema,
  apiErrorSchema,
  dashboardSchema,
  healthResponseSchema,
  imagesPageSchema,
  projectsPageSchema,
  publicSettingsSchema,
  MAX_IMAGE_BYTES,
  adminImageSchema,
  adminImagesPageSchema,
  imageTypes,
  uploadUrlResponseSchema,
  aiProvidersSchema,
  generateResponseSchema,
  type AiProvider,
  type GenerateRequest,
  type GenerateResponse,
  type ActivityPage,
  type AdminProject,
  type AdminProjectsPage,
  type ContactInput,
  type DashboardData,
  type HealthResponse,
  type ImagesPage,
  type ProjectCreate,
  type ProjectsPage,
  type ProjectUpdate,
  type PublicSettings,
  type SettingsInput,
  type AdminImage,
  type AdminImagesPage,
  type ImageUpdate,
} from "../../shared/schema";

const API_URL = import.meta.env.VITE_API_URL as string;
const IMAGES_BASE_URL = import.meta.env.VITE_IMAGES_BASE_URL as string;

// Thrown for any non-2xx response, with the HTTP status so callers can react to 401/403.
export class ApiRequestError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

// One small fetch helper; every API call below goes through it.
async function request(
  path: string,
  init: { token?: string | null; method?: string; body?: unknown } = {},
): Promise<unknown> {
  const hasBody = init.body !== undefined;
  const res = await fetch(`${API_URL}${path}`, {
    method: init.method ?? "GET",
    headers: {
      ...(init.token ? { Authorization: `Bearer ${init.token}` } : {}),
      ...(hasBody ? { "Content-Type": "application/json" } : {}),
    },
    body: hasBody ? JSON.stringify(init.body) : undefined,
  });
  if (!res.ok) {
    const body = apiErrorSchema.safeParse(await res.json().catch(() => null));
    throw new ApiRequestError(
      res.status,
      body.success ? body.data.error.message : `Request failed (${res.status})`,
    );
  }
  return res.json();
}

export async function getHealth(): Promise<HealthResponse> {
  return healthResponseSchema.parse(await request("/api/health"));
}

export async function getPublicSettings(): Promise<PublicSettings> {
  return publicSettingsSchema.parse(await request("/api/public/settings"));
}

export async function getProjects(): Promise<ProjectsPage> {
  return projectsPageSchema.parse(
    await request("/api/public/projects?pageSize=6"),
  );
}

export async function getImages(opts: {
  page: number;
  category?: string;
}): Promise<ImagesPage> {
  const params = new URLSearchParams({
    page: String(opts.page),
    pageSize: "12",
  });
  if (opts.category) params.set("category", opts.category);
  return imagesPageSchema.parse(await request(`/api/public/images?${params}`));
}

export async function sendContact(input: ContactInput): Promise<void> {
  await request("/api/public/contact", { method: "POST", body: input });
}

// Image URLs are built from the stored R2 key, never stored in the database.
export function imageUrl(key: string): string {
  return `${IMAGES_BASE_URL}/${key}`;
}

// ---------- Admin calls (Phase 4) ----------
// Each takes Clerk's getToken so a fresh token is used for every request.
type GetToken = () => Promise<string | null>;

async function adminRequest(
  getToken: GetToken,
  path: string,
  init: { method?: string; body?: unknown } = {},
): Promise<unknown> {
  return request(path, { ...init, token: await getToken() });
}

export async function getAdminDashboard(
  getToken: GetToken,
): Promise<DashboardData> {
  return dashboardSchema.parse(
    await adminRequest(getToken, "/api/admin/dashboard"),
  );
}

export async function getAdminActivity(
  getToken: GetToken,
): Promise<ActivityPage> {
  return activityPageSchema.parse(
    await adminRequest(getToken, "/api/admin/activity?pageSize=8"),
  );
}

export async function getAdminSettings(
  getToken: GetToken,
): Promise<PublicSettings> {
  return publicSettingsSchema.parse(
    await adminRequest(getToken, "/api/admin/settings"),
  );
}

export async function updateAdminSettings(
  getToken: GetToken,
  input: SettingsInput,
): Promise<PublicSettings> {
  return publicSettingsSchema.parse(
    await adminRequest(getToken, "/api/admin/settings", {
      method: "PATCH",
      body: input,
    }),
  );
}

export async function getAdminProjects(
  getToken: GetToken,
  page: number,
): Promise<AdminProjectsPage> {
  return adminProjectsPageSchema.parse(
    await adminRequest(
      getToken,
      `/api/admin/projects?page=${page}&pageSize=20`,
    ),
  );
}

export async function createAdminProject(
  getToken: GetToken,
  input: ProjectCreate,
): Promise<AdminProject> {
  return adminProjectSchema.parse(
    await adminRequest(getToken, "/api/admin/projects", {
      method: "POST",
      body: input,
    }),
  );
}

export async function updateAdminProject(
  getToken: GetToken,
  id: string,
  input: ProjectUpdate,
): Promise<AdminProject> {
  return adminProjectSchema.parse(
    await adminRequest(getToken, `/api/admin/projects/${id}`, {
      method: "PATCH",
      body: input,
    }),
  );
}

export async function deleteAdminProject(
  getToken: GetToken,
  id: string,
): Promise<void> {
  await adminRequest(getToken, `/api/admin/projects/${id}`, {
    method: "DELETE",
  });
}

// ---------- Admin image calls (Phase 5) ----------

export type ImageMeta = {
  title: string;
  description: string | null;
  category: string;
  altText: string;
};

// Early check in the browser. The API repeats the real check on the stored file.
export function validateImageFile(file: File): void {
  if (!(imageTypes as readonly string[]).includes(file.type))
    throw new Error("Use a JPEG, PNG or WebP image.");
  if (file.size === 0) throw new Error("That file is empty.");
  if (file.size > MAX_IMAGE_BYTES)
    throw new Error("The image must be 10 MB or smaller.");
}

export async function getAdminImages(
  getToken: GetToken,
  params: { page: number; search?: string; category?: string; status?: string },
): Promise<AdminImagesPage> {
  const q = new URLSearchParams({ page: String(params.page), pageSize: "20" });
  if (params.search) q.set("search", params.search);
  if (params.category) q.set("category", params.category);
  if (params.status) q.set("status", params.status);
  return adminImagesPageSchema.parse(
    await adminRequest(getToken, `/api/admin/images?${q}`),
  );
}

// Asks the API for a presigned link, then sends the file straight to R2. Returns the pending key.
async function sendToStorage(
  getToken: GetToken,
  path: string,
  file: File,
): Promise<string> {
  validateImageFile(file);
  const { uploadUrl, key } = uploadUrlResponseSchema.parse(
    await adminRequest(getToken, path, {
      method: "POST",
      body: { contentType: file.type, size: file.size },
    }),
  );
  let res: Response;
  try {
    res = await fetch(uploadUrl, {
      method: "PUT",
      headers: { "Content-Type": file.type },
      body: file,
    });
  } catch {
    throw new Error(
      "Could not reach image storage. Check the bucket's CORS settings.",
    );
  }
  if (!res.ok)
    throw new Error("Image storage rejected the upload. Please try again.");
  return key;
}

export async function uploadNewImage(
  getToken: GetToken,
  file: File,
  meta: ImageMeta & {
    status: "draft" | "published";
    prompt?: string; // set for AI-generated images
    provider?: string;
    model?: string;
  },
): Promise<AdminImage> {
  const key = await sendToStorage(
    getToken,
    "/api/admin/images/upload-url",
    file,
  );
  return adminImageSchema.parse(
    await adminRequest(getToken, "/api/admin/images/complete-upload", {
      method: "POST",
      body: { key, ...meta },
    }),
  );
}

export async function replaceImageFile(
  getToken: GetToken,
  id: string,
  file: File,
): Promise<AdminImage> {
  const key = await sendToStorage(
    getToken,
    `/api/admin/images/${id}/replace-url`,
    file,
  );
  return adminImageSchema.parse(
    await adminRequest(getToken, "/api/admin/images/complete-upload", {
      method: "POST",
      body: { key, replaceImageId: id },
    }),
  );
}

export async function updateAdminImage(
  getToken: GetToken,
  id: string,
  input: ImageUpdate,
): Promise<AdminImage> {
  return adminImageSchema.parse(
    await adminRequest(getToken, `/api/admin/images/${id}`, {
      method: "PATCH",
      body: input,
    }),
  );
}

export async function deleteAdminImage(
  getToken: GetToken,
  id: string,
): Promise<void> {
  await adminRequest(getToken, `/api/admin/images/${id}`, { method: "DELETE" });
}

// ---------- AI generation (Phase 6) ----------

export async function getAiProviders(
  getToken: GetToken,
): Promise<AiProvider[]> {
  return aiProvidersSchema.parse(
    await adminRequest(getToken, "/api/admin/ai/providers"),
  );
}

export async function generateImage(
  getToken: GetToken,
  input: GenerateRequest,
): Promise<GenerateResponse> {
  return generateResponseSchema.parse(
    await adminRequest(getToken, "/api/admin/ai/generate", {
      method: "POST",
      body: input,
    }),
  );
}
