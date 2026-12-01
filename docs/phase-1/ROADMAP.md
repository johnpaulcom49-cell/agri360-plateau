# AGRI360 PLATEAU — Delivery Roadmap

This roadmap is a proposed sequence, not a commitment or approved government schedule.

## Gate 0 — Product and governance sign-off

- Interview representative farmers, buyers, experts, storage/logistics operators and public stakeholders.
- Validate language, connectivity, usability and required workflows in Plateau State.
- Confirm legal operator/controller, pilot authorization, support ownership and data-sharing boundaries.
- Approve privacy notice, NDPA obligations, retention/deletion, provider contracts and incident plan.

**Exit:** signed product scope, pilot plan, lawful data basis, named operator and privacy/security owner.

## Gate 1 — Close implementation gaps

- Complete role-specific workflows and user journey gaps in marketplace, experts, storage/logistics and government operations.
- Add focused tests for authorization, status transitions, malformed input, uploads and failure states.
- Correct/verify RLS and column permissions against actual roles in a disposable Supabase project.
- Complete documentation, account verification guidance and accessibility fixes.

**Exit:** QA evidence and security review accepted by project owner; no unresolved launch-blocking issue.

## Gate 2 — Controlled staging

- Configure distinct staging services and non-sensitive demonstration records.
- Apply migrations, configure auth redirect URLs, storage buckets, CORS and integration test accounts.
- Run end-to-end smoke tests, RLS tests, mobile checks, backup and restore drill.
- Verify alerts, logs, rate limits, integration failure handling and recovery runbooks.

**Exit:** signed staging test report, no production secrets/data in demo, operational owners on call.

## Gate 3 — Limited pilot

- Deploy only after explicit approval and with data minimization, user notice and support channels.
- Invite approved pilot users; use authorized/consented records, never copied personal data for demonstration.
- Monitor errors, user feedback, access logs, costs, performance and data-subject requests.
- Review outcomes against agreed baseline and pause/rollback criteria.

**Exit:** project owner approves broader release from measured evidence.

## Gate 4 — Scale and iterate

- Improve reliability and offline/low-connectivity experience based on field feedback.
- Add only approved integrations, data exports and automation with privacy and security impact reviews.
- Reassess access roles, retention, backup schedules, disaster recovery and vendor arrangements periodically.

## Current position

Local implementation and deployment preparation exist, but no live staging or production deployment, live RLS validation, backup drill or real production smoke test has been performed. Credentials, service-account approvals and operator/legal decisions remain prerequisites.
