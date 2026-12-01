# STEP 3 Backend Setup

This package is the Express/TypeScript API for AGRI360 PLATEAU. It is intentionally separate
from the Next.js frontend so business rules are never duplicated in the browser.

## Prerequisites

- Node.js 20+ (verified on `v24.20.0`)
- pnpm 12+ (verified on `12.14.0`)
- A real Supabase project

## Install

```bash
pnpm install --no-frozen-lockfile
```

`pnpm-workspace.yaml` explicitly allows `esbuild` build scripts; do not remove that entry
unless you also change the test/build tooling.

## Configure

```bash
cp .env.example apps/api/.env
```

Replace only the Supabase and database placeholders with values from your own Supabase project.
Keep `apps/api/.env` out of Git. Full variable list: `docs/ENVIRONMENT.md`.

## Apply database migrations

```bash
pnpm --filter @agri360/api db:migrate
```

The runner requires `DATABASE_URL`. Applied files are tracked in `public.schema_migrations`.

## Run

```bash
pnpm --filter @agri360/api dev
pnpm --filter @agri360/api build
pnpm --filter @agri360/api start
```

## Verify

```bash
pnpm --filter @agri360/api test
pnpm --filter @agri360/api typecheck
pnpm --filter @agri360/api lint
```

Health check:

```bash
curl http://localhost:4000/health
```

`integrationsConfigured` only reports whether credentials were supplied. It does **not**
claim Gemini, Google Maps or WhatsApp were contacted or verified.
