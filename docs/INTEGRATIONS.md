# Step 5 External Integration Guide

## Status

| Integration | Status | Current behaviour |
| --- | --- | --- |
| Gemini | Awaiting credentials | Backend service is implemented; requests return a configuration error without a key |
| WhatsApp | Development fallback | Consent, opt-out, history, test endpoint and webhook architecture are implemented; no message is sent without credentials |
| Google Maps | Awaiting credentials | Browser map, geocoding and directions endpoints are implemented; missing credentials produce clear unavailable states |
| Chart.js | Implemented | Government charts use live database records and show empty states |

## Gemini

Set `GEMINI_API_KEY` and optionally `GEMINI_MODEL`. The key remains server-side.

- Diagnosis and chat endpoints validate Gemini response structures.
- Gemini failures return explicit API errors.
- AI harvest assessments are qualitative and stored with model and prompt versions.
- AI output must not be treated as laboratory confirmation or invented measured data.

## WhatsApp

Set:

- `WHATSAPP_ACCESS_TOKEN`
- `WHATSAPP_PHONE_NUMBER_ID`
- `WHATSAPP_BUSINESS_ACCOUNT_ID`
- `WHATSAPP_WEBHOOK_VERIFY_TOKEN`
- `WHATSAPP_APP_SECRET`
- `WHATSAPP_API_VERSION`

Configure the Meta webhook at:

`https://YOUR_API_HOST/api/v1/notifications/whatsapp`

Subscribe to message and status events. For local testing, expose the API through an HTTPS tunnel.

Consent is stored in `profiles.whatsapp_opted_in`. Incoming `STOP`, `unsubscribe`, or `opt out` messages update consent. Test messages do not claim delivery; an identifier indicates only that Meta accepted the send request.

## Google Maps

Set separate server and browser keys:

- `GOOGLE_MAPS_SERVER_KEY`
- `GOOGLE_MAPS_BROWSER_KEY`

The browser key must be restricted by authorised website origins and the required Maps JavaScript APIs. The server key must remain private and be restricted to server IP/API usage where supported.

Storage records require latitude and longitude to appear on the map. Logistics provider location rendering requires provider-location fields to be added to the provider database model; it does not fabricate provider locations.

## Chart.js

The government analytics endpoint uses:

- live profiles
- farms
- harvest records
- diagnoses
- marketplace products
- storage facilities
- transportation requests

Date filters are applied only where database date fields exist. The UI clearly separates unconfirmed diagnoses and unverified storage records.

## Local setup

1. Copy `.env.example` to `apps/api/.env`.
2. Add real credentials only when approved.
3. Apply migrations with `pnpm db:migrate`.
4. Start API and web applications.
5. Test `/health` for credential presence; it is not an operational claim.
