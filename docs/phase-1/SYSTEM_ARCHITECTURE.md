# AGRI360 PLATEAU — System Architecture

**Status:** current implementation architecture; production configuration not verified.

## Current topology

```mermaid
flowchart LR
  Browser[Browser / Next.js web app] -->|same-origin proxy, HttpOnly session cookie| Web[Next.js server]
  Web -->|HTTPS JSON and multipart requests| API[Express TypeScript API]
  API -->|JWT-scoped queries and RLS| DB[(Supabase Auth + Postgres)]
  API -->|private signed uploads| Storage[(Supabase Storage)]
  API -. optional key .-> Gemini[Gemini API]
  API -. optional key .-> Maps[Google Maps APIs]
  API -. approved business integration .-> WhatsApp[WhatsApp Business Cloud API]
  API --> Logs[Structured application logs / health endpoints]
```

## Components and trust boundaries

- **Next.js web (`apps/web`)** renders public pages and authenticated role workspaces. Browser-to-API traffic uses Next route handlers that forward the HttpOnly session token; service credentials do not belong in this runtime.
- **Express API (`apps/api`)** validates input, authenticates Supabase access tokens, applies role checks, calls external integrations and queries Supabase. It uses user-scoped Supabase clients for ordinary data access and an admin client only for controlled administrative operations.
- **Supabase Auth/Postgres** owns identity and durable records. SQL migrations define schema, constraints, RLS and private storage rules. RLS is a second authorization boundary, not a substitute for API checks.
- **External services** are optional and independently failing. Their credentials, quotas, data processing terms, approved accounts and production connectivity have not been verified.

## Main data flows

1. User signs in; API returns a short-lived access token and the web route stores it in an HttpOnly cookie.
2. Browser requests same-origin Next API proxy; proxy forwards the cookie as a bearer token to the API.
3. API verifies the token and role, validates request data, then accesses Supabase using the user's token so RLS applies.
4. Sensitive file access uses restricted buckets and signed URLs after ownership/role checks.
5. AI/Maps/WhatsApp requests are made server-side; provider failures must be surfaced as safe, bounded errors.
6. Sensitive administrative actions should be audited without copying credentials or unnecessary personal data into logs.

## Deployable targets

The repository is prepared for a Vercel web deployment and Render API deployment. These are configuration choices only; no service has been deployed or verified. See [deployment guide](../DEPLOYMENT.md).

## Reliability and security requirements

- Separate development, demo and production Supabase projects and credentials.
- Configure strict `FRONTEND_URL`, CORS origins, auth redirect allow-list and secure cookie settings.
- Apply migrations through a reviewed, backed-up deployment process.
- Test RLS with realistic user JWTs and separate role accounts before data is loaded.
- Configure monitoring, backups, retention, recovery drills and incident response outside source code.
- Keep provider API keys, service-role key and database credentials out of client bundles, Git and logs.

## Known architecture gaps

- No verified production API/web URLs or provider account configuration.
- No live migration/RLS/storage-policy execution was available during this review.
- No production backup policy or recovery drill was verified.
- AI/Maps/WhatsApp external delivery is credential-, approval- and configuration-dependent.
- Operational monitoring and alert delivery require deployment-side configuration.
