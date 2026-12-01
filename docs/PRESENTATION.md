# AGRI360 PLATEAU — Stakeholder Presentation

**Audience:** project stakeholders, potential partners and public-sector representatives  
**Status:** presentation script for a local implementation review. It does not imply a government partnership, endorsement, pilot, deployment or farmer adoption.

## Slide 1 — AGRI360 PLATEAU

**Empowering Farmers. Protecting Harvests. Transforming Agriculture.**

A role-based agricultural platform in development for Plateau State, Nigeria.

**Presenter note:** Introduce this as a software project seeking stakeholder validation, not an operating state program.

## Slide 2 — The agricultural coordination challenge

The project brief identifies needs around:

- Keeping useful farm, crop and harvest records.
- Accessing crop support while recognizing diagnostic uncertainty.
- Connecting produce sellers and buyers.
- Discovering actual storage and transport services.
- Giving authorized administrators a responsible view of platform records.

**Presenter note:** These are problem statements to validate with local users. Do not present them as quantified findings or state-wide research.

## Slide 3 — Vision and product principles

- Connect participants through secure, role-based workflows.
- Help farmers record and organize agricultural activity.
- Support, but do not replace, qualified agricultural expertise.
- Use only real user/provider data for availability, prices and analytics.
- Protect private farmer and government records.

## Slide 4 — Farmer experience

Farmers can create farm and location records, add crops, record harvests, request indicative AI crop support, publish produce listings and request registered storage or transport services.

**Current implementation:** local Next.js/API screens and routes exist.  
**Not verified:** live authentication/database, a complete field-ready workflow, offline operation or production uploads.

## Slide 5 — Buyer and marketplace experience

Buyers browse active product listings. Approved buyer accounts can send enquiries. Farmers create listings as drafts and explicitly publish or pause them. Order records capture workflow status and listing-price snapshots.

**Limitations:** no payment processing, inventory reservation across concurrent orders, guaranteed supply or complete quote/fulfillment/dispute interface.

## Slide 6 — Experts, storage and logistics

- Experts can review assigned cases after approval.
- Storage managers register inactive/unverified facilities, then provide actual availability after approval.
- Logistics providers register inactive/unverified services and vehicles before approved use.

**Limitations:** expert knowledge-base and assignment tooling, facility pricing/contact fields, provider geolocation, advanced matching and full service lifecycles remain incomplete.

## Slide 7 — Government intelligence and AI

- Government views are role-restricted and derive from platform records.
- AI FarmDoctor and the assistant provide indicative decision support only.
- An AI output is not a laboratory-confirmed diagnosis, measured outcome or pesticide prescription.

**Presenter note:** Government access requires controlled approval; the platform has no verified endorsement or partnership. Do not project empty/test records as public statistics.

## Slide 8 — Architecture

Next.js web application → Express TypeScript API → Supabase Auth/PostgreSQL/Storage; optional Gemini, Google Maps and WhatsApp services are accessed server-side.

The repository includes RLS migrations, private storage definitions, API validation, role checks and a deployment workflow. The new database hardening migration still requires staging execution and role testing.

## Slide 9 — Verified implementation status

**Local code and test evidence**

- Automated API tests, static checks and production builds are run in the repository; report the latest results from `docs/QA/01_QUALITY_ASSURANCE_REPORT.md`.
- Selected local browser smoke tests were performed earlier for sign-in/registration and protected dashboard behavior.
- CI is configured to run lint, type-check, tests and builds.

**Not performed**

- No production frontend or API deployment; production URLs do not exist yet.
- No production Supabase migration/RLS/storage test or production smoke test.
- No live Gemini, Maps or WhatsApp end-to-end verification.
- No farmer adoption, service impact or economic outcome measurement.

## Slide 10 — Readiness and next steps

1. Confirm product ownership, user requirements, pilot scope and authorized decision-makers.
2. Obtain privacy/legal review and define data retention, deletion, support and incident processes.
3. Configure separate staging services; apply and test migrations with realistic role accounts.
4. Complete missing user workflows and accessibility/low-connectivity testing.
5. Execute staging end-to-end, security, backup/restore and integration tests.
6. Proceed to a limited pilot only after explicit approvals and documented test evidence.

## Practical local demonstration flow

Use synthetic accounts and obviously fictional records only. Create the accounts through local setup; no credentials are included here.

1. **Public landing:** open `/`, review the role groups and solution cards. Note that card routes require sign-in.
2. **Registration/auth:** create a synthetic account, verify-email UI and password recovery UI; do not claim email delivery unless a configured provider actually sends it.
3. **Farmer records:** sign in as a synthetic farmer, create a farm/crop/harvest and view the harvest workspace.
4. **FarmDoctor/assistant:** demonstrate a test response only if the AI provider is configured; otherwise show the safe unavailable state. Label any response as AI-generated and indicative.
5. **Marketplace:** create a listing, show its draft-only state, explicitly publish it and pause it.
6. **Buyer controls:** show that an unverified synthetic buyer is blocked from enquiry; describe approval workflow rather than bypassing it.
7. **Storage/logistics:** show provider/facility records as unverified/inactive. Do not imply service availability until approved synthetic records are explicitly created.
8. **Government/expert:** use only pre-approved synthetic role accounts and synthetic records; show role restrictions and analytics provenance.
9. **Close:** show current limitations and next approvals; do not present local test records as production results.

## Claims and demonstration rules

- Label each screenshot/record as implemented UI, synthetic data, in-memory test result or actual live record.
- Never invent partnerships, endorsements, adoption, production, price, capacity or impact figures.
- Do not use real farmer personal data for demonstration without authorization and privacy safeguards.
- Record production smoke-test evidence only after tests run against the deployed URL with approved accounts.
