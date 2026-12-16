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
