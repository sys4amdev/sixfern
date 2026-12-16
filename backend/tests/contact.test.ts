import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import app from "../src/index";
import { contactInputSchema } from "../../shared/schema";

const env = {
  FRONTEND_ORIGIN: "http://localhost:5173",
  DATABASE_URL: "",
  CLERK_SECRET_KEY: "sk_test_fake",
  ADMIN_CLERK_USER_IDS: "",
  CONTACT_LIMITER: { limit: async () => ({ success: true }) },
  RESEND_API_KEY: "re_test",
  CONTACT_TO_EMAIL: "to@example.com",
  CONTACT_FROM_EMAIL: "from@example.com",
};
const valid = {
  name: "Ada",
  email: "ada@example.com",
  subject: "Hello",
  message: "This is a long enough message.",
};

const post = (body: unknown, e: object = env) =>
  app.request(
    "/api/public/contact",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
    e,
  );

describe("contact form", () => {
  const fetchMock = vi.fn();
  beforeEach(() => {
    fetchMock.mockReset();
    fetchMock.mockImplementation(
      async () => new Response("{}", { status: 200 }),
    );
    vi.stubGlobal("fetch", fetchMock);
    vi.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => vi.unstubAllGlobals());

  it("schema rejects bad input", () => {
    expect(
      contactInputSchema.safeParse({ ...valid, email: "nope" }).success,
    ).toBe(false);
    expect(
      contactInputSchema.safeParse({ ...valid, subject: "a\nb" }).success,
    ).toBe(false);
    expect(
      contactInputSchema.safeParse({ ...valid, message: "short" }).success,
    ).toBe(false);
    expect(contactInputSchema.safeParse(valid).success).toBe(true);
  });

  it("returns 400 for invalid input and sends nothing", async () => {
    const res = await post({ ...valid, email: "nope" });
    expect(res.status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("honeypot: returns ok but sends nothing", async () => {
    const res = await post({ ...valid, website: "http://spam.example" });
    expect(res.status).toBe(200);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("returns 429 when rate limited", async () => {
    const limited = {
      ...env,
      CONTACT_LIMITER: { limit: async () => ({ success: false }) },
    };
    expect((await post(valid, limited)).status).toBe(429);
  });

  it("returns 503 when email is not configured", async () => {
    const res = await post(valid, { ...env, RESEND_API_KEY: undefined });
    expect(res.status).toBe(503);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("sends through Resend and returns ok", async () => {
    const res = await post(valid);
    expect(res.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://api.resend.com/emails");
    expect(JSON.parse(init.body)).toMatchObject({
      to: ["to@example.com"],
      reply_to: "ada@example.com",
    });
  });

  it("returns 502 when Resend fails", async () => {
    fetchMock.mockImplementation(
      async () => new Response("boom", { status: 500 }),
    );
    expect((await post(valid)).status).toBe(502);
  });
});
