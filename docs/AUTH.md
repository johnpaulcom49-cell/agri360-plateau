# Authentication and Authorisation

## Flow

1. `POST /auth/register` accepts only `farmer`, `buyer`, `expert`,
   `logistics_provider` or `storage_manager`. `government_admin` is rejected by strict
   Zod validation, so a client cannot self-assign elevated access.
2. Supabase Auth creates the user; `profiles.role` is set server-side with the service key.
3. `POST /auth/login` returns an access token. The browser should receive it through a
   server-managed cookie/session route, not `localStorage`.
4. Every protected request sends `Authorization: Bearer <token>`.
5. Middleware verifies the token with Supabase Auth, then reads the **authoritative** role
   from `profiles` via the service-role client. JWT metadata is not trusted for role checks.
6. User data queries use `createUserClient(token)`, so PostgreSQL RLS still applies.
7. Service-role client is used only for role lookup, verification decisions, expert approval
   and audit writes.

## Roles

| Role | Self-registerable | Main writes |
| --- | --- | --- |
| `farmer` | yes | own farms, locations, farm crops, harvests, risk assessments |
| `buyer` | yes | own profile only |
| `expert` | yes, unverified until approved | risk assessments after approval |
| `logistics_provider` | yes | no operational endpoints enabled yet |
| `storage_manager` | yes | no operational endpoints enabled yet |
| `government_admin` | **no** | oversight, verification decisions, reports, announcements |

## Government administrator access

1. User submits `POST /auth/government-access-request` with identity and justification.
2. A `verification_requests` row is created with `subject_type = 'government_admin'`.
3. The user's role remains unchanged.
4. An existing authorised `government_admin` approves via
   `POST /government/verifications/:id/decision`.
5. Only then is `profiles.role` changed to `government_admin`.

Initial bootstrap of the first government administrator must be done by an authorised
operator against the database; this API deliberately does not expose a self-service path.

## Validation and errors

- All request bodies/params/queries use strict Zod schemas; unknown fields are rejected.
- Uploads enforce bucket-role mapping, MIME type, size limit and path ownership.
- Reports use a filename whitelist and CSV escaping.
- Missing/invalid token: `401 UNAUTHORIZED`; wrong role: `403 FORBIDDEN`; unimplemented
  module: `501 NOT_IMPLEMENTED`.
