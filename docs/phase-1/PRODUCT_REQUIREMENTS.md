# AGRI360 PLATEAU — Product Requirements

**Status:** implementation baseline; stakeholder review and approval outstanding  
**Scope:** Plateau State, Nigeria  
**Evidence note:** This is derived from the supplied project brief and repository implementation. It is not a validated needs assessment, government-approved specification, or evidence of partnership.

## Product intent

Build a role-based agricultural platform that can help farmers manage farm and harvest information and connect with buyers, agricultural experts, storage operators, logistics providers, and authorized administrators.

## User groups

| Group | Intended need | Access boundary |
| --- | --- | --- |
| Farmer | Keep farm/crop/harvest records; request crop support; publish produce; request storage/transport | Own records and public active listings |
| Buyer | Discover produce and contact sellers; follow an agreed order | Active public listings and own enquiries/orders |
| Agricultural expert | Review assigned crop cases and provide professional input | Assigned cases only; approval required |
| Storage manager | Register a facility and manage availability/reservations | Facilities they manage |
| Logistics provider | Register a provider/vehicles and manage assigned requests | Provider records and assigned requests |
| Government administrator | Review authorized aggregate and operational information | Privileged access granted only by an authorized operator |

## User problems and proposed outcomes

- Agricultural records can be fragmented: offer private farm, crop and harvest records.
- Produce discovery and contact can be difficult: offer a listing catalogue and enquiries.
- Diagnosis support can be inaccessible: provide indicative AI guidance and a route to expert review.
- Storage/transport availability can be difficult to discover: let approved providers publish actual capacity and farmers request service.
- Program oversight can lack timely records: provide role-protected administrative summaries from platform data.

These are problem hypotheses from the project brief; local farmer, buyer, expert, provider and government research is still required.

## Product principles

1. Private records are not public by default; enforce authorization in API and database RLS.
2. Do not invent prices, yields, availability, distances, partnerships, endorsements or impact.
3. AI responses are indicative, disclose uncertainty and do not claim laboratory confirmation.
4. Government access is not self-service; privileged accounts require controlled provisioning.
5. Degrade gracefully when external AI, mapping, messaging or network services are unavailable.
6. Design for mobile use, limited bandwidth and clear errors.

## Functional scope

### Implemented local baseline

- Registration/login, email verification, password recovery/reset, profile and role gates.
- Farm, location, crop, harvest and risk record APIs and screens.
- FarmDoctor diagnosis/case screens and AI-backed assistance subject to credentials.
- Marketplace catalogue, farmer draft/publish/pause workflow, enquiries and order records.
- Storage facility/availability/reservation APIs and logistics provider/vehicle/request APIs.
- AI assistant conversations; government summaries, review queues, exports and announcements.
- Notifications, private upload flows, Maps integration endpoints, WhatsApp scaffolding.

Implementation does not imply live production readiness. See [final delivery report](../FINAL_DELIVERY_REPORT.md).

### Not complete or not verified

- Live production deployment and real production smoke tests.
- Production Supabase/RLS, provider credentials, backups and recovery drill.
- Complete lifecycle workflows and role-specific management experiences across every module.
- A production-ready legal/privacy notice, retention schedule and approved privacy contact.
- Production user research, field validation, farmer accessibility testing and verified demonstrations.

## Non-functional requirements

- Authorization enforced at route and database policy layers, with tests for cross-user access.
- Secrets remain server-side; frontend receives only explicitly public configuration.
- Requests are validated; errors omit credentials, SQL details and private records.
- Use private object storage, signed access and restrictive upload type/size checks.
- Maintain audit records for privileged and sensitive actions.
- Record operational health and integration availability without exposing secret values.
- Support HTTPS, secure cookies, allow-listed CORS and deployment-specific auth redirects.

## Success measures to define with stakeholders

Do not publish targets or claims before baseline research. Candidate measures for an approved pilot include task completion, successful farmer record creation, enquiry response time, storage reservation completion, accessibility/usability results, incident rates, data correction/deletion response time and integration availability.

## Decisions required before pilot

- Confirm product owner/controller legal identity, operating model, support contact and escalation.
- Validate user needs and languages, connectivity/device constraints and field workflows.
- Approve account verification evidence requirements and the review service-level process.
- Decide what government data may be collected, who may view it and under what authority.
- Approve data retention/deletion, hosting region, vendor contracts and privacy assessment.
- Select pilot participants, safeguards, demonstration data policy and support capacity.
