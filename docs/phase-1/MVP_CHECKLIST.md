# AGRI360 PLATEAU — MVP Readiness Checklist

Legend: **Local** = present in repository; **Partial** = a portion exists; **Blocked** = requires configuration, stakeholder decision or live verification. “Local” is not a production-pass claim.

## Product and interface

- [x] Public landing page, role-based registration/login and responsive app shell (local implementation).
- [x] Farmer farms, crops and harvest record workflows (local implementation).
- [x] Marketplace active catalogue and farmer draft/publish/pause flow (local implementation).
- [ ] Complete role-prefixed routes and all role-specific operational actions (partial).
- [ ] Full accessibility, mobile/tablet and constrained-network field validation (blocked).
- [ ] User research, language/accessibility requirements and pilot acceptance criteria (blocked).

## Identity, security and data

- [x] Server-side token verification, role checks, request schemas and database RLS migrations (local implementation).
- [x] Email verification and password recovery UI/API paths (local implementation; auth provider behavior unverified).
- [x] Private storage policy definitions and upload route checks (local implementation; live permissions unverified).
- [ ] Live RLS and role-permission test against a separate Supabase project (blocked).
- [ ] Review and harden broad table update policies/privileged columns, plus verify changes in PostgreSQL (open security work).
- [ ] Approve controller identity, legal basis, privacy contact, retention/deletion and NDPA assessment (blocked).
- [ ] Verify production secret handling, CORS, cookies, redirect URLs, backups and recovery (blocked).

## Modules

- [x] Farm, harvest, diagnosis, marketplace, storage, logistics, assistant and government API modules exist locally.
- [ ] Expert knowledge base, advanced report/complaint management and granular government administration (partial).
- [ ] Marketplace quotation/order fulfillment and storage/logistics lifecycle management (partial).
- [ ] Real, verified external service data; no sample figures may be presented as live (blocked).

## Operations and launch

- [x] CI workflow and deployment configuration prepared locally.
- [ ] Production Supabase migration, storage and auth-provider verification (blocked).
- [ ] Deploy frontend/API; configure approved domains/HTTPS and monitoring (blocked).
- [ ] Test approved non-real demo accounts through every required production route (blocked).
- [ ] Test real integrations and all mobile breakpoints in production (blocked).
- [ ] Execute backup restore/recovery drill and incident response walkthrough (blocked).
- [ ] Obtain operator, legal/privacy and pilot approval before collecting real farmer data (blocked).
