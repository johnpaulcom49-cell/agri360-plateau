# Security Testing Report

## Passed checks

- Government endpoints require government administrator role.
- Farm writes require farmer role and ownership.
- AI conversations are scoped to the owner.
- Government verification cannot be self-assigned through registration.
- WhatsApp webhook verify token cannot match an empty configuration.
- Webhook signing secret is required before accepting POST events.
- WhatsApp recipient phone numbers are not stored in delivery event records.
- Server Maps credentials are not returned to browser configuration.
- Gemini and Maps server credentials remain backend-only.
- Security middleware applies Helmet, CORS, JSON limits, and rate limiting.

## Remaining security validation

Live Supabase RLS has not been exercised without credentials.
Live signed webhook signatures have not been received from Meta.
Live Maps key restrictions and Gemini credentials have not been tested.

## Known security controls

- Profile updates are limited to self-update columns.
- Activity logs are append-only.
- AI and notification data have ownership policies.
- Private records are also checked by backend authorization.
