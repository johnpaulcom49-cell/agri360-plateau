# Database and Storage

## Apply migrations

The repository migrations are in `supabase/migrations/`; apply them in ascending filename order to the intended Supabase project:

```bash
pnpm db:migrate
```

The command requires the target database credentials. No live production database was available in this review, so migration application and deployed schema/RLS status are **not verified**. Back up the target before applying migrations and use a separate staging project first.

| Migration | Purpose |
| --- | --- |
| `0001_helpers.sql` | Extensions, role/ownership helpers, timestamp triggers |
| `0002_identity.sql` | Profiles, expert profiles, verification requests, auth profile trigger |
| `0003_farms_harvests.sql` | Crop reference, farms, locations, farm crops, harvests and risk assessments |
| `0004_diagnosis.sql` | Crop diagnoses, images and expert cases |
| `0005_marketplace.sql` | Categories, products, enquiries, orders and order items |
| `0006_storage_logistics.sql` | Storage facilities/availability/reservations and logistics providers/vehicles/requests |
| `0007_ai_audit.sql` | AI conversations/messages, notifications, announcements and audit log |
| `0008_rls.sql` | RLS policies and initial grants |
| `0009_storage.sql` | Private storage buckets and access policies |
| `0010_views.sql` | Government summary views |
| `0011_reference_seed.sql` | Reference crop and category labels, no farmer/business data |
| `0012_marketplace_replies.sql` | Farmer response field for buyer enquiries |
| `0013_integrations.sql` | WhatsApp consent and delivery event records |
| `0014_sensitive_update_hardening.sql` | Restricted column updates, reservation permissions, immutable identifiers and order/transport transitions |

## Principal relationships

- `auth.users` 1:1 `profiles`; new profiles start as the least-privileged `farmer` and unverified.
- `profiles` 1:N `farms` through `farms.owner_id`; farms have `farm_locations`, `farm_crops` and `harvests`.
- `farm_crops` references `crops`; harvests may reference a farm crop and have qualitative `harvest_risk_assessments`.
- `crop_diagnoses` references a farmer and optionally a farm/crop; diagnoses have private `diagnosis_images` and may have assigned `expert_cases`.
- `profiles` 1:N `marketplace_products` through `farmer_id`; products may reference a category, farm and harvest.
- `buyer_enquiries` connect buyer, farmer and product; `orders` connect buyer/farmer and contain `order_items`.
- `profiles` 1:N `storage_facilities` through `manager_id`; facilities have availability and farmer reservations.
- `profiles` 1:1 `logistics_providers` through `profile_id`; providers register vehicles and may serve transport requests.
- `verification_requests` track account review; AI conversation/message, notification, announcement and audit tables capture other platform events.

## Security and integrity

- RLS should remain enabled for all application tables; route authorization and RLS are separate defenses.
- Public catalogue queries are restricted to active products and approved/active facilities/providers.
- Storage buckets are private. Uploads and downloads should use short-lived signed URLs after ownership and role checks.
- Migration `0014` restricts updates to fields needed by the API, prevents order/transport assignment changes, derives order-item prices from active listings and constrains status transitions. It has not been applied or exercised on a live PostgreSQL project; validate it in staging before production.
- Order totals are calculated from order items in SQL; clients must not supply totals. Order quantities are checked against listing quantity per order, but inventory is not reserved across concurrent orders.
- Reservation capacity, farm coordinates, numeric units, date ordering and diagnosis confidence flags have database constraints/triggers.
- Audit rows are intended to be append-only for authenticated users.

## Development and demonstration data

Migration seeds contain reference labels only. Do not put real farmer, government or pilot information into development/demonstration systems. Use clearly synthetic accounts and records and keep production, staging and development Supabase projects separate.

## Backups and recovery

Backup schedules, point-in-time recovery entitlement, retention, restore ownership and recovery objectives depend on the selected Supabase plan and operator decisions. Confirm them in the provider console, document RPO/RTO, encrypt and restrict backup access, and perform a restore drill before launch. No backup or recovery drill has been verified.

## Migration safety

1. Review SQL and migration order; verify no secrets or real data are present.
2. Take/confirm a recoverable backup of the target.
3. Apply and inspect migrations in staging using separate credentials.
4. Test RLS with anon, farmer, buyer, expert, provider, manager and government JWTs.
5. Test private file access and role/status transitions; ensure unauthorized queries return no data.
6. Apply to production only after written approval and a recovery plan.
