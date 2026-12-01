# Row Level Security Policies

RLS is enabled on every public table in `supabase/migrations/0008_rls.sql`. The Express
role checks are a second barrier; neither layer is treated as optional.

## Helpers

`SECURITY DEFINER` helpers avoid recursive policies:

- `owns_farm(farm_id)`
- `owns_product(product_id)`
- `manages_facility(facility_id)`
- `owns_provider(provider_id)`
- `participates_in_order(order_id)`
- `can_view_diagnosis(diagnosis_id)`
- `current_role()` reads the authoritative role from `profiles`

## Summary

| Area | Read | Write |
| --- | --- | --- |
| `profiles` | self or government_admin | self may update only non-privileged columns; role changes require service-role code |
| `expert_profiles` | approved experts, self, government_admin | self creates unapproved; government_admin approves |
| `verification_requests` | owner or government_admin | owner inserts `pending`; government_admin decides |
| `crops`, `marketplace_categories` | active rows to anon/authenticated | government_admin; crops also allow approved experts |
| `farms` | owner or government_admin | insert requires `farmer` and `owner_id = auth.uid()` |
| `farm_locations`, `farm_crops`, `harvests` | owning farmer or government_admin | owning farmer or government_admin |
| `harvest_risk_assessments` | owning farmer, government_admin, assigned expert | same, plus approved expert when source is `expert` |
| `crop_diagnoses`, `diagnosis_images` | owner, assigned expert or government_admin | farmer creates unconfirmed diagnosis; owner uploads own images |
| `expert_cases` | government_admin, assigned expert, diagnosis owner | government_admin inserts; assigned expert updates |
| `marketplace_products` | active to anon; owner/government_admin otherwise | farmer creates `draft`; owner/government_admin updates; owner deletes |
| `buyer_enquiries` | buyer, farmer or government_admin | approved buyer inserts |
| `orders`, `order_items` | buyer/farmer participants or government_admin | buyer creates order; participants/government_admin manage |
| `storage_facilities`, `storage_availability` | approved active rows, manager or government_admin | manager/government_admin; new records start unverified/inactive |
| `storage_reservations` | farmer, facility manager or government_admin | farmer creates `requested`; capacity trigger enforces limits |
| `logistics_providers`, `logistics_vehicles` | approved active rows, owner or government_admin | owner/government_admin; new providers start unverified/inactive |
| `transportation_requests` | farmer, assigned provider or government_admin | farmer creates `requested` with `distance_km` null until a real source supplies it |
| `ai_conversations`, `ai_messages`, `notifications` | owner or government_admin (conversations only) | owner only |
| `announcements` | published/audience-targeted, author or government_admin | government_admin only |
| `platform_activity_logs` | government_admin only | authenticated may insert; update/delete revoked |

## Storage buckets

All buckets are private: `avatars`, `farm-photos`, `diagnosis-images`, `product-photos`,
`facility-photos`, `verification-documents`. Object paths start with the user UUID.
The API also checks bucket/role mapping, MIME type, file size and read ownership before
issuing short-lived signed URLs.

## Government views

`0010_views.sql` creates `security_invoker = true` summary views. They aggregate live rows
instead of storing hardcoded statistics, and `gov_storage_summary` normalises capacity units
before summing.
