import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Replace Clerk's verifier so route tests need no real keys.
vi.mock("@clerk/backend", () => ({ verifyToken: vi.fn() }));
import { verifyToken } from "@clerk/backend";
import app from "../src/index";
import { openai } from "../src/ai";

const webpBytes = new Uint8Array([
  0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, 0, 0, 0, 0, 0, 0,
  0, 0,
]);
const b64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
const okImage = () => Response.json({ data: [{ b64_json: b64(webpBytes) }] });

const fetchMock = vi.fn();
beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => vi.unstubAllGlobals());

describe("openai provider", () => {
  const env = { OPENAI_API_KEY: "sk-test" } as never;
  const run = () => openai.generate(env, "a red kite", "gpt-image-2", "square");

  it("calls the images endpoint and returns the base64 image", async () => {
    fetchMock.mockImplementation(async () => okImage());
    expect(await run()).toEqual({
      imageBase64: b64(webpBytes),
      contentType: "image/webp",
    });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://api.openai.com/v1/images/generations");
    expect(init.headers.Authorization).toBe("Bearer sk-test");
    const body = JSON.parse(init.body);
    expect(body).toMatchObject({
      model: "gpt-image-2",
      prompt: "a red kite",
      n: 1,
      size: "1024x1024",
    });
    expect(body).not.toHaveProperty("response_format"); // GPT Image models always return base64
  });

  it("maps a rejected key to a safe 502 without leaking details", async () => {
    fetchMock.mockImplementation(async () =>
      Response.json(
        { error: { code: "invalid_api_key", message: "secret detail" } },
        { status: 401 },
      ),
    );
    const err = await run().catch((e) => e);
    expect(err).toMatchObject({ status: 502 });
    expect(err.message).not.toContain("secret detail");
  });

  it("maps rate limits or no credit to 429", async () => {
    fetchMock.mockImplementation(async () =>
      Response.json({ error: {} }, { status: 429 }),
    );
    await expect(run()).rejects.toMatchObject({ status: 429 });
  });

  it("maps a moderation block to 422", async () => {
    fetchMock.mockImplementation(async () =>
      Response.json({ error: { code: "moderation_blocked" } }, { status: 400 }),
    );
    await expect(run()).rejects.toMatchObject({ status: 422 });
  });

  it("maps a timeout to 504", async () => {
    fetchMock.mockRejectedValue(
      Object.assign(new Error("timed out"), { name: "TimeoutError" }),
    );
    await expect(run()).rejects.toMatchObject({ status: 504 });
  });

  it("fails clearly when no image comes back", async () => {
    fetchMock.mockImplementation(async () => Response.json({ data: [] }));
    await expect(run()).rejects.toMatchObject({ status: 502 });
  });
});

describe("POST /api/admin/ai/generate", () => {
  const env = {
    FRONTEND_ORIGIN: "http://localhost:5173",
    DATABASE_URL: "",
    CLERK_SECRET_KEY: "sk_test_fake",
    ADMIN_CLERK_USER_IDS: "user_admin",
    CONTACT_LIMITER: { limit: async () => ({ success: true }) },
    AI_LIMITER: { limit: async () => ({ success: true }) },
    OPENAI_API_KEY: "sk-test",
  };
  const valid = {
    provider: "openai",
    model: "gpt-image-2",
    prompt: "A calm harbour at dawn",
    size: "landscape",
  };
  const post = (body: unknown, e: object = env) =>
    app.request(
      "/api/admin/ai/generate",
      {
        method: "POST",
        headers: {
          Authorization: "Bearer t",
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
      },
      e,
    );

  beforeEach(() =>
    vi.mocked(verifyToken).mockResolvedValue({ sub: "user_admin" } as never),
  );

  it("returns 503 when the provider is not configured", async () => {
    const res = await post(valid, { ...env, OPENAI_API_KEY: undefined });
    expect(res.status).toBe(503);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("returns 429 when rate limited", async () => {
    const res = await post(valid, {
      ...env,
      AI_LIMITER: { limit: async () => ({ success: false }) },
    });
    expect(res.status).toBe(429);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("returns 400 for an unknown model", async () => {
    expect((await post({ ...valid, model: "not-a-model" })).status).toBe(400);
  });

  it("returns the generated image", async () => {
    fetchMock.mockImplementation(async () => okImage());
    const res = await post(valid);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      imageBase64: b64(webpBytes),
      contentType: "image/webp",
      provider: "openai",
      model: "gpt-image-2",
    });
  });

  it("returns 502 when the provider returns something that is not an image", async () => {
    fetchMock.mockImplementation(async () =>
      Response.json({
        data: [{ b64_json: btoa("this is plain text, not an image") }],
      }),
    );
    expect((await post(valid)).status).toBe(502);
  });

  it("lists providers without exposing any key", async () => {
    const res = await app.request(
      "/api/admin/ai/providers",
      { headers: { Authorization: "Bearer t" } },
      env,
    );
    expect(res.status).toBe(200);
    const json = (await res.json()) as unknown[];
    expect(json[0]).toMatchObject({ id: "openai", configured: true });
    expect(JSON.stringify(json)).not.toContain("sk-test");
  });
});
