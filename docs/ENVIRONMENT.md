# Environment Variables

The root `.env.example` is an annotated template covering API, database and web settings. Copy API values to `apps/api/.env`; copy `API_ORIGIN`, `NODE_ENV` and optionally `LOCAL_DEMO_AUTH` to `apps/web/.env.local`. Never commit either copy. Provider dashboards must receive production values through protected environment settings.

## Required

| Name | Purpose |
| --- | --- |
| `SUPABASE_URL` | Supabase project URL |
| `SUPABASE_ANON_KEY` | Public anon key; used only server-side with Supabase Auth |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-only key for role lookup, verification decisions and audit writes |
| `DATABASE_URL` | Direct Postgres URL used only by `pnpm --filter @agri360/api db:migrate` |
| `API_ORIGIN` | Web server only: API origin used by the Next.js proxy; set to the Render API origin in Vercel |
| `LOCAL_DEMO_AUTH` | Web development only; set to `true` to enable synthetic UI-only demo accounts. Ignored in production. |

Production refuses to start if Supabase values still match placeholder patterns
(`YOUR_`, `placeholder`, `example.com`).

Local development also requires real Supabase URL, anon key, and service-role key values. Copy `apps/api/.env.example` to `apps/api/.env`, replace those three placeholders from the Supabase project dashboard, and then run `pnpm dev`. The command runs an API environment preflight before starting either app. Without this configuration the registration API cannot connect to Supabase.

For interface-only work before Supabase is available, set `LOCAL_DEMO_AUTH=true` in `apps/web/.env.local` and run `pnpm dev:web`. This issues a local-only UI session using the sample credentials shown on the login page; it does not create accounts or provide database/API functionality. Demo auth is guarded by `NODE_ENV=development` and is disabled in production.

## Optional with defaults

| Name | Default | Purpose |
| --- | --- | --- |
| `NODE_ENV` | `development` | `development`, `test` or `production` |
| `PORT` | `4000` | HTTP port |
| `LOG_LEVEL` | `info` | Pino level |
| `FRONTEND_URL` | `http://localhost:3000` | Allowed browser origin |
| `RATE_LIMIT_WINDOW_MS` | `900000` | Rate-limit window |
| `RATE_LIMIT_MAX` | `300` | Requests per IP per window |

## External integrations (not configured)

| Name | Status |
| --- | --- |
| `GEMINI_API_KEY` | Empty; reusable Gemini integration is implemented but waiting for credentials |
| `GEMINI_MODEL` | Default Gemini model |
| `GOOGLE_MAPS_SERVER_KEY` | Empty; server geocoding/directions are implemented but waiting for credentials |
| `GOOGLE_MAPS_BROWSER_KEY` | Empty; browser map rendering is implemented but waiting for credentials |
| `WHATSAPP_ACCESS_TOKEN` | Empty |
| `WHATSAPP_PHONE_NUMBER_ID` | Empty |
| `WHATSAPP_BUSINESS_ACCOUNT_ID` | Empty |
| `WHATSAPP_WEBHOOK_VERIFY_TOKEN` | Empty |
| `WHATSAPP_APP_SECRET` | Empty; enables webhook signature verification |
| `WHATSAPP_API_VERSION` | `v23.0` |

## Security rules

- The service-role key must never be sent to the browser or used in Next.js client code.
- Ordinary user reads/writes use `createUserClient(token)` so PostgreSQL RLS remains enforced.
- `DATABASE_URL` is for migrations only; the API runtime does not use it.
