import { beforeEach, describe, expect, it, vi } from "vitest";
import { Hono } from "hono";

// Replace Clerk's verifier so the test needs no network or real keys.
vi.mock("@clerk/backend", () => ({ verifyToken: vi.fn() }));
import { Token, verifyToken } from "@clerk/backend";
import { isAdmin, requireAdmin, type AppEnv } from "../src/auth";

const env = {
  FRONTEND_ORIGIN: "http://localhost:5173",
  DATABASE_URL: "",
  CLERK_SECRET_KEY: "sk_test_fake",
  ADMIN_CLERK_USER_IDS: "user_admin, user_other",
};

function makeApp() {
  const app = new Hono<AppEnv>();
  app.use("*", requireAdmin);
  app.get("/ok", (c) => c.json({ userId: c.get("userId") }));
  return app;
}

const withToken = { headers: { Authorization: "Bearer fake-token" } };

describe("requireAdmin", () => {
  beforeEach(() => vi.mocked(verifyToken).mockReset());

  it("returns 401 when there is no token", async () => {
    const res = await makeApp().request("/ok", {}, env);
    expect(res.status).toBe(401);
  });

  it("returns 401 when the token is invalid", async () => {
    vi.mocked(verifyToken).mockImplementationOnce(async () => {
      throw new Error("bad token");
    });

    const res = await makeApp().request("/ok", withToken, env);
    expect(res.status).toBe(401);
  });

  it("returns 403 for a signed-in user who is not an admin", async () => {
    vi.mocked(verifyToken).mockResolvedValue({ sub: "user_stranger" } as never);
    const res = await makeApp().request("/ok", withToken, env);
    expect(res.status).toBe(403);
  });

  it("lets an allowlisted admin through", async () => {
    vi.mocked(verifyToken).mockResolvedValue({ sub: "user_admin" } as never);
    const res = await makeApp().request("/ok", withToken, env);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ userId: "user_admin" });
  });
});

describe("isAdmin", () => {
  it("is false when the allowlist is empty or missing", () => {
    expect(isAdmin("user_admin", "")).toBe(false);
    expect(isAdmin("user_admin", undefined)).toBe(false);
  });
});
