# Test Plan

## Automated testing

- Vitest API integration tests.
- Supertest HTTP request tests.
- TypeScript type checking.
- ESLint.
- Next.js and Express production builds.

## Manual/browser testing

- Login and registration pages.
- Desktop and mobile viewport smoke checks.
- Authenticated module journeys when live credentials are available.

## Database testing

- Fake-Supabase API tests cover record creation and ownership.
- Live RLS and migration testing are pending Supabase credentials.

## Integration testing

- Gemini, WhatsApp, Google Maps, and Chart.js are tested with explicit local fallbacks where credentials are unavailable.
- No integration is declared operational without a real external response.
