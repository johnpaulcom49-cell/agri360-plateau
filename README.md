
# AGRI360 PLATEAU

AGRI360 PLATEAU is a role-based agricultural platform in development for Plateau State. It includes local implementations of farm and harvest management, AI-supported crop diagnosis, marketplace activity, storage and logistics, farming assistance, government analytics, and external integration fallbacks. No production deployment, government partnership, farmer adoption, or measured impact is claimed.

## Technology

- Next.js App Router and React
- TypeScript
- Tailwind CSS
- TanStack Query
- Express.js
- Supabase PostgreSQL, Auth and Storage
- Gemini API
- WhatsApp Cloud API
- Google Maps APIs
- Chart.js

## Repository layout

- `apps/web`: Next.js frontend
- `apps/api`: Express API
- `supabase/migrations`: database migrations
- `docs`: architecture, operations and QA documentation

## Local setup

Requirements:

- Node.js 22+
- pnpm 12+
- A Supabase project for live authentication and database operations

Install dependencies:

```bash
corepack enable
pnpm install --frozen-lockfile
```

Copy environment templates:

```bash
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env.local
```

Before starting the full application, replace the Supabase placeholders in `apps/api/.env` with the URL, anon key and service-role key from your Supabase project. `pnpm dev` checks this configuration first and will stop with setup instructions if it is missing or still contains placeholders. Account registration cannot work without a reachable API and valid Supabase credentials.

Run migrations against the target Supabase database:

```bash
pnpm db:migrate
```

Start the applications:

```bash
pnpm dev:api
pnpm dev:web
```

Open `http://localhost:3000`.

### Local-only demo sign-in

If you do not have Supabase credentials yet, set `LOCAL_DEMO_AUTH=true` in `apps/web/.env.local` and restart the web development server. Use any sample account shown on the sign-in page with the shared demo password `demo-pass-123`. Demo sessions only unlock the interface; they create no real accounts, and API-backed data/actions remain unavailable until Supabase and the API are configured. This option is restricted to `next dev` and is disabled in production.

## Testing

```bash
pnpm test
pnpm typecheck
pnpm lint
pnpm build
```

The test suite uses an isolated in-memory Supabase implementation. It does not validate live RLS or external credentials.

## Deployment

- Frontend provider: Vercel
- API provider: Render
- Database: Supabase

The repository includes:

- `render.yaml` for Render API configuration
- `vercel.json` for root build settings
- `.github/workflows/ci.yml` for test/build checks

Render environment variables and Vercel `API_ORIGIN` must be set in provider dashboards. Never commit secrets.

See [deployment guide](docs/DEPLOYMENT.md).

## Documentation

- [Environment variables](docs/ENVIRONMENT.md)
- [External integrations](docs/INTEGRATIONS.md)
- [API reference](docs/API.md)
- [Database, migrations and storage](docs/DATABASE.md)
- [User guide](docs/USER_GUIDE.md)
- [Security and privacy review](docs/SECURITY_PRIVACY.md)
- [Operations, backups and recovery](docs/OPERATIONS.md)
- [Quality assurance report](docs/QA/01_QUALITY_ASSURANCE_REPORT.md)
- [Production readiness checklist](docs/QA/10_PRODUCTION_READINESS_CHECKLIST.md)
- [Final delivery report](docs/FINAL_DELIVERY_REPORT.md)
- [Stakeholder presentation and demonstration](docs/PRESENTATION.md)
- [Phase 1 product requirements and architecture](docs/phase-1/PRODUCT_REQUIREMENTS.md)

## Production status

The repository is not production-ready. Migrations, including `0014_sensitive_update_hardening.sql`, must be applied and tested against a staging Supabase project. Production credentials, provider approvals, account configuration, backup/recovery verification, authenticated smoke testing and privacy/legal sign-off are outstanding. Do not copy real farmer or government data into development or demonstration environments.
# agri360-plateau
AI-powered agricultural ecosystem connecting farmers, buyers, experts, and government institutions across Plateau State, Nigeria.
210d010fe16d53378a43ed9b9a6f0d70cc1c2979
