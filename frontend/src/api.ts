// frontend/src/api.ts

import {
  apiErrorSchema,
  healthResponseSchema,
  meResponseSchema,
  type HealthResponse,
  type MeResponse,
} from "../../shared/schema";

const API_URL = import.meta.env.VITE_API_URL as string;

// Throw for any non-2xx response, with the HTTP status so callers can react to 401/403.
export class ApiRequestError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

// One small fetch helper; every API call below goes through it.
async function request(path: string, token?: string | null): Promise<unknown> {
  const res = await fetch(`${API_URL}${path}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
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

// temporary Phase 2 call; replase by real admin calls in phase 4
export async function getAdminMe(token: string | null): Promise<MeResponse> {
  return meResponseSchema.parse(await request("/api/admin/me", token));
}
