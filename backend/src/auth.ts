import { verifyToken } from "@clerk/backend";
import { createFactory } from "hono/factory";
import { HTTPException } from "hono/http-exception";

// Environment shared by the whole Worker.
export type AppEnv = {
  Bindings: {
    FRONTEND_ORIGIN: string;
    DATABASE_URL: string;
    CLERK_SECRET_KEY: string;
    ADMIN_CLERK_USER_IDS: string;
    CONTACT_LIMITER: {
      limit(options: { key: string }): Promise<{ success: boolean }>;
    };
    RESEND_API_KEY?: string;
    CONTACT_TO_EMAIL?: string;
    CONTACT_FROM_EMAIL?: string;
    R2_ACCOUNT_ID?: string;
    R2_ACCESS_KEY_ID?: string;
    R2_SECRET_ACCESS_KEY?: string;
    R2_BUCKET?: string;

    OPENAI_API_KEY?: string;
    AI_LIMITER: {
      limit(options: { key: string }): Promise<{ success: boolean }>;
    };
  };
  Variables: { userId: string };
};

// An empty or missing allowlist means nobody is an admin (fail closed).
export function isAdmin(
  userId: string,
  allowlist: string | undefined,
): boolean {
  if (!allowlist) return false;
  return allowlist
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean)
    .includes(userId);
}

// 401 = no or bad Clerk token. 403 = valid user who is not on the allowlist.
const factory = createFactory<AppEnv>();
export const requireAdmin = factory.defineMiddleware(async (c, next) => {
  c.header("Cache-Control", "no-store"); // admin responses are never cached

  const header = c.req.header("Authorization");
  const token = header?.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) throw new HTTPException(401, { message: "Sign in required." });

  let userId: string;
  try {
    const payload = await verifyToken(token, {
      secretKey: c.env.CLERK_SECRET_KEY,
      authorizedParties: [c.env.FRONTEND_ORIGIN], // token must come from our frontend
    });
    userId = payload.sub;
  } catch {
    throw new HTTPException(401, { message: "Invalid or expired session." });
  }

  if (!isAdmin(userId, c.env.ADMIN_CLERK_USER_IDS)) {
    throw new HTTPException(403, { message: "Admin access required." });
  }

  c.set("userId", userId);
  await next();
});
