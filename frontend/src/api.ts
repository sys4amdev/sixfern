import { healthResponseSchema, type HealthResponse } from "../../shared/schema";

const API_URL = import.meta.env.VITE_API_URL as string;

// One small fetch helper; every API call below goes through it.
async function request(path: string): Promise<unknown> {
  const res = await fetch(`${API_URL}${path}`);
  if (!res.ok) throw new Error(`Request failed (${res.status})`);
  return res.json();
}

export async function getHealth(): Promise<HealthResponse> {
  // Parse with the shared schema so a wrong response shape fails loudly.
  return healthResponseSchema.parse(await request("/api/health"));
}
