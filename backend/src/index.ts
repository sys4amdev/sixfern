import { Hono } from "hono";
import { cors } from "hono/cors";
import { HTTPException } from "hono/http-exception";
import { healthResponseSchema } from "../../shared/schema";

type AppEnv = { Bindings: { FRONTEND_ORIGIN: string } };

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
    // Parsing with the shared schema keeps the API and the frontend in agreement.
    healthResponseSchema.parse({
      ok: true,
      service: "sixfern-api",
      time: new Date().toISOString(),
    }),
  ),
);

// One central error handler: consistent JSON shape, never leaks internals.
app.onError((err, c) => {
  if (err instanceof HTTPException) {
    return c.json(
      { error: { code: "http_error", message: err.message } },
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
