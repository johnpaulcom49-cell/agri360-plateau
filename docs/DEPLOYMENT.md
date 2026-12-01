# Production Deployment Guide

## Deployment layout

- Frontend: Vercel
- API: Render
- Database and storage: Supabase
- Custom domain: not configured

## Before deploying

1. Create separate development and production Supabase projects.
2. Apply migrations to the production database.
3. Configure Supabase Auth redirect URLs.
4. Configure private Storage buckets and policies.
5. Configure all credentials as provider environment variables.
6. Confirm the Vercel domain and Render API origin.
7. Run CI and migration checks.

## GitHub

The intended private repository is:

`https://github.com/johnpaulcom49-cell/agri360-plateau`

The current working tree contains uncommitted project work, and no remote is configured. This review has not staged, committed or pushed any files. Do not stage the entire tree blindly. After the owner reviews the exact changes, stage only approved paths and inspect both the staged diff and ignored/untracked files. Push only from an explicitly authorized account and only when the owner requests it.

Confirm real `.env` files, credential dumps and local data are ignored and absent from the staged diff. `.env.example` contains placeholders only.

## Render API

Use `render.yaml` or create a Web Service with:

- Build: `corepack enable && pnpm install --frozen-lockfile && pnpm --filter @agri360/api build`
- Start: `node apps/api/dist/server.js`
- Health check: `/health`
- Readiness check: `/ready`

Set `NODE_ENV=production`, `PORT=10000`, real Supabase credentials, `FRONTEND_URL`, and optional integration credentials.

## Vercel frontend

Configure the project to use `apps/web` as the root directory. Set:

- `API_ORIGIN=https://YOUR_RENDER_API`
- `NODE_ENV=production`

Do not set private Supabase service-role or Gemini keys in Vercel frontend variables.

## Supabase

1. Apply migrations using `DATABASE_URL`.
2. Verify RLS policies with all six roles.
3. Verify private buckets.
4. Configure Auth redirect URLs for the Vercel origin.
5. Create backups and test restoration.

## Health and readiness

- `/health`: process and integration credential presence
- `/ready`: Supabase database connectivity

The health endpoint does not assert that external integrations work.

## Launch delay conditions

Launch must wait for:

- Real production Supabase credentials.
- Migration and RLS verification.
- Approved external credentials where integrations are expected.
- Production Vercel/Render URLs.
- Authenticated smoke-test accounts.
