# API Reference

Base URL: `http://localhost:4000/api/v1` (production URL not assigned or deployed).

Success responses use `{ "success": true, "data": ..., "meta": ... }`; errors use `{ "success": false, "error": { "code": "...", "message": "..." } }`. Authenticated requests use a Supabase access token forwarded by the Next.js server proxy as a bearer token. Do not send service-role credentials from a browser.

Paginated list routes accept `page` and `pageSize`; validated limits are applied by the API. JSON bodies are validated and unknown fields are rejected on schemas marked strict.

## Health

| Method | Path | Access | Purpose |
| --- | --- | --- | --- |
| GET | `/health` | Public | Liveness and configured-integration flags (no secret values) |
| GET | `/ready` | Public | Checks required database connectivity |

## Authentication and account

| Method | Path | Access | Purpose |
| --- | --- | --- | --- |
| POST | `/auth/register` | Public | Register an allow-listed self-service role |
| POST | `/auth/login` | Public | Sign in and issue a short-lived access token |
| POST | `/auth/verify-email` | Public | Verify a token-hash or confirmed Supabase access-token flow |
| POST | `/auth/forgot-password` | Public | Request a non-enumerating reset email |
| POST | `/auth/reset-password` | Public, recovery credential required | Update password from recovery token |
| POST | `/auth/logout` | Authenticated | Revoke the current session |
| GET/PATCH | `/auth/me` | Authenticated | Read/update self profile |
| GET | `/auth/permissions` | Authenticated | Return server-side role permissions |
| GET/POST | `/auth/verification` | Authenticated | Read or submit own verification request |
| POST | `/auth/government-access-request` | Authenticated | Request privileged role review; does not elevate account |
| GET | `/users/:id` | Authenticated | Read permitted profile details |
| GET | `/users/experts` | Authenticated | List permitted expert profiles |

## Farm and crop records

| Method | Path | Access | Purpose |
| --- | --- | --- | --- |
| GET/POST | `/farms` | Authenticated / farmer | List owned farms / create farm |
| GET/PATCH/DELETE | `/farms/:id` | Owner / farmer | Read, update or soft-delete a farm |
| GET/POST | `/farms/:id/locations` | Owner / farmer | List or add farm locations |
| PATCH/DELETE | `/farms/:id/locations/:locationId` | Farmer, owner-scoped | Update or remove a location |
| GET | `/crops` | Public | List active crop references |
| GET | `/crops/:id` | Public | Read crop reference |
| GET | `/crops/farms/:farmId/crops` | Authenticated, owner-scoped | List crops on a farm |
| POST | `/crops/farms/:farmId/crops` | Farmer, owner-scoped | Record a planted crop |
| PATCH/DELETE | `/crops/farm-crops/:id` | Farmer, owner-scoped | Update or remove farm crop record |
| GET | `/harvests` | Authenticated, owner-scoped | List harvests |
| GET | `/harvests/calendar` | Authenticated, owner-scoped | Read harvest schedule |
| POST | `/harvests` | Farmer | Record harvest |
| GET/PATCH | `/harvests/:id` | Owner-scoped / farmer | Read/update harvest |
| GET | `/harvests/:id/risk-assessments` | Owner-scoped | List qualitative assessments |
| POST | `/harvests/:id/risk-assessments` | Farmer, expert, government admin | Add permitted risk assessment |

## FarmDoctor and experts

| Method | Path | Access | Purpose |
| --- | --- | --- | --- |
| GET/POST | `/diagnoses` | Authenticated / farmer | List own accessible diagnoses / create assessment |
| GET | `/diagnoses/:id` | Owner or assigned expert | Read diagnosis and permitted related case details |
| POST | `/diagnoses/:id/request-expert` | Farmer, owner-scoped | Request expert review |
| GET | `/expert/cases` | Approved expert or government admin | List accessible assigned cases |
| POST | `/expert/cases` | Government admin | Assign an approved expert |
| PATCH | `/expert/cases/:id` | Approved expert, assigned case | Save expert notes/resolution |

AI diagnostic output is indicative, not a laboratory-confirmed diagnosis. External model availability depends on server credentials and provider access.

## Marketplace

| Method | Path | Access | Purpose |
| --- | --- | --- | --- |
| GET | `/products/categories` | Public | List active categories |
| GET | `/products` | Public | Browse active products; supports category, search, LGA and price filters |
| POST | `/products` | Farmer | Create a private `draft` listing |
| GET | `/products/mine` | Farmer | List own listings, including drafts |
| GET | `/products/:id` | Public where RLS permits | Read a visible listing |
| PATCH/DELETE | `/products/:id` | Farmer, owner-scoped | Update listing / pause listing |
| GET/POST | `/enquiries` | Authenticated / approved buyer | Read permitted enquiries / send an enquiry |
| PATCH | `/enquiries/:id/reply` | Farmer, owner-scoped | Reply to an enquiry |
| GET/POST | `/orders` | Buyer / buyer | Read permitted orders / create order with items |
| PATCH | `/orders/:id/status` | Buyer or farmer participant | Change status through allowed role-specific transitions |

Buyer verification must be approved before marketplace enquiries are accepted. Order items use the active listing's current price, not a buyer-supplied price; requests must not exceed the listing quantity. Orders capture agreed terms; the platform does not process payments. The database does not currently reserve/decrement inventory across separate orders.

## Storage and logistics

| Method | Path | Access | Purpose |
| --- | --- | --- | --- |
| GET/POST | `/storage/facilities` | Public / storage manager | Browse approved facilities / register inactive, unverified facility |
| GET | `/storage/facilities/mine` | Storage manager | List facilities managed by this account |
| GET/POST | `/storage/facilities/:id/availability` | Public / facility manager | Read availability / publish an availability window |
| GET | `/storage/facilities/:id/availability/mine` | Facility manager | Read own availability windows, including closed windows |
| POST | `/storage/reservations` | Farmer | Request capacity in an availability window |
| GET | `/storage/reservations` | Authenticated participant | List own/facility-managed reservations |
| PATCH | `/storage/reservations/:id` | Facility manager | Approve, decline or complete reservation |
| GET/POST | `/logistics/providers` | Public / logistics provider | Browse approved providers / register inactive, unverified provider |
| GET | `/logistics/providers/mine` | Logistics provider | Read own provider profile and vehicles |
| POST | `/logistics/vehicles` | Logistics provider | Register a vehicle |
| PATCH | `/logistics/vehicles/:id` | Vehicle owner | Change availability |
| GET/POST | `/transport-requests` | Participant / farmer | List permitted requests / create transport request |
| PATCH | `/transport-requests/:id/status` | Farmer or assigned provider | Update request through permitted transitions |

Provider/facility registration does not make the record publicly active: authorized approval is required. Prices, capacity, routes and availability must be supplied by real operators.

## AI assistant, maps and communications

| Method | Path | Access | Purpose |
| --- | --- | --- | --- |
| GET/POST | `/ai/conversations` | Authenticated | List/create own assistant conversations |
| GET | `/ai/conversations/:id/messages` | Owner | Read own conversation |
| PATCH/DELETE | `/ai/conversations/:id` | Owner | Update/archive or delete conversation |
| POST | `/ai/conversations/:id/messages` | Owner | Submit a question and receive available assistant response |
| GET | `/maps/config` | Public | Public browser key/config status, never server secret |
| POST | `/maps/geocode` | Authenticated | Geocode an approved address input |
| POST | `/maps/directions` | Authenticated | Request route/distance from configured provider |
| GET | `/notifications` | Authenticated | Read own notifications |
| PATCH | `/notifications/:id/read` | Authenticated | Mark own notification as read |
| PATCH | `/notifications/preferences/whatsapp` | Authenticated | Update own WhatsApp consent |
| POST | `/notifications/whatsapp/test` | Government admin | Test send; actual delivery is not asserted |
| GET/POST | `/notifications/whatsapp` | Provider webhook | Verify and receive WhatsApp delivery events |

External integrations can be unavailable or unapproved. No successful live integration test is claimed.

## Government and reports

Government administrator routes include:

- `GET /government/overview`
- `GET /government/analytics`
- `GET /government/farms`
- `GET /government/harvests`
- `GET /government/diagnoses`
- `GET /government/storage`
- `GET /government/marketplace`
- `GET /government/verifications`
- `POST /government/verifications/:id/decision`
- `GET /government/activity-logs`
- `POST /government/announcements`
- `GET /reports/:file` for whitelisted CSV exports

All require authenticated `government_admin` authorization. This does not imply a government partnership or deployment.

## Uploads

- `POST /uploads/signed-url`: request authorized upload access for a permitted bucket.
- `POST /uploads/signed-url-read`: request time-limited access after ownership/role checks.

Buckets are defined as private in SQL migrations; deployed bucket policies and provider configuration must be independently verified.

## Errors and incomplete behavior

The API uses safe error codes including `VALIDATION_ERROR`, `UNAUTHORIZED`, `FORBIDDEN`, `NOT_FOUND`, `CONFLICT`, `RATE_LIMITED`, integration-unavailable codes and `INTERNAL_ERROR`. Do not treat an unconfigured integration or a local test as a live production success.

Detailed schemas are enforced in the corresponding Zod schemas under `apps/api/src/modules/`. An OpenAPI 3 specification has not yet been generated.
