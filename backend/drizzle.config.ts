import { readFileSync } from "node:fs";
import { defineConfig } from "drizzle-kit";

// drizzle-kit does not read .dev.vars, so read it here when the variable is not already set.
function fromDevVars(name: string): string | undefined {
  try {
    const line = readFileSync(".dev.vars", "utf8")
      .split("\n")
      .find((l) => l.startsWith(`${name}=`));
    return line?.slice(name.length + 1).trim();
  } catch {
    return undefined;
  }
}

// Migrations use the session pooler (DATABASE_MIGRATE_URL), falling back to DATABASE_URL.
const url =
  process.env.DATABASE_MIGRATE_URL ??
  fromDevVars("DATABASE_MIGRATE_URL") ??
  process.env.DATABASE_URL ??
  fromDevVars("DATABASE_URL");

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/db.ts",
  out: "./migrations",
  dbCredentials: { url: url ?? "" },
});
