// backend/src/index.ts

import { Hono } from "hono";
import { cors } from "hono/cors";
import { HTTPException } from "hono/http-exception";
import { healthResponseSchema } from "../../shared/schema";
import { adminRoutes } from "./admin.routes";
import type { AppEnv } from "./auth";
import { publicRoutes } from "./public.routes";

const app = new Hono<AppEnv>();

// CORS: only the frontend's origin is allowed (read from the environment per request).
app.use("/api/*", (c, next) =>
  cors({
    origin: c.env.FRONTEND_ORIGIN,
    allowMethods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allowHeaders: ["Content-Type", "Authorization"],
    maxAge: 600,
  })(c, next),
);

app.get("/api/health", (c) =>
  c.json(
    healthResponseSchema.parse({
      ok: true,
      service: "sixfern-api",
      time: new Date().toISOString(),
    }),
  ),
);

app.route("/api/public", publicRoutes);
app.route("/api/admin", adminRoutes);

const ERROR_CODES: Record<number, string> = {
  400: "validation_error",
  401: "unauthorized",
  403: "forbidden",
  404: "not_found",
  429: "rate_limited",
  502: "bad_gateway",
  503: "unavailable",
  409: "conflict",
  422: "provider_rejected",
  504: "timeout",
};

// One central error handler: consistent JSON shape, never leaks internals.
app.onError((err, c) => {
  if (err instanceof HTTPException) {
    return c.json(
      {
        error: {
          code: ERROR_CODES[err.status] ?? "http_error",
          message: err.message,
        },
      },
      err.status,
    );
  }
  console.error(err);
  return c.json(
    { error: { code: "internal_error", message: "Something went wrong." } },
    500,
  );
});

app.notFound((c) =>
  c.json({ error: { code: "not_found", message: "Route not found." } }, 404),
);

export default app;
