# sixfern

Portfolio and business website for Sixfern Software.
Two independent apps in one repo: `frontend/` (React + Vite) and `backend/` (Hono on Cloudflare Workers),
sharing only `shared/schemas.ts` (Zod schemas and types).

## Requirements

Node 20+, pnpm (`corepack enable`), git.

## Setup

```bash
pnpm install
cp backend/.dev.vars.example backend/.dev.vars
cp frontend/.env.example frontend/.env.local
```

## Run locally (two terminals)

```bash
pnpm dev:api   # backend  -> http://localhost:8787
pnpm dev:web   # frontend -> http://localhost:5173
```

Health check: http://localhost:8787/api/health

## Checks

```bash
pnpm typecheck
pnpm build
pnpm test
```

## Environment variables

| App      | File         | Name              | Purpose             |
| -------- | ------------ | ----------------- | ------------------- |
| frontend | `.env.local` | `VITE_API_URL`    | Backend base URL    |
| backend  | `.dev.vars`  | `FRONTEND_ORIGIN` | Allowed CORS origin |

More variables are added in later phases. Deployment is documented in Phase 7.
