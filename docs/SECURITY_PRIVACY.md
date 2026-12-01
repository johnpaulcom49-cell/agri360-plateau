# Security and Privacy Review

**Review status:** code and configuration review only. No live Supabase project, production hosting, provider accounts or independent penetration test was available. This is not a security certification or legal compliance opinion.

## Implemented safeguards (repository evidence)

- API validates request bodies/parameters with Zod, checks bearer tokens and enforces role gates.
- Next.js proxy stores the access token in an HttpOnly cookie and forwards it server-side; frontend bundles must not contain Supabase service-role or integration secrets.
- Supabase migrations enable RLS and define ownership/role policies and private storage buckets.
- Upload routes validate allowed buckets, type and size and issue signed access after authorization.
- Health/readiness responses avoid returning secret values; application errors use safe messages.
- Rate limiting, security middleware, CORS allow-listing and webhook signature verification exist in code.
- Sensitive government/verification actions write audit events.
- Migration `0014_sensitive_update_hardening.sql` narrows selected update/insert grants and adds ownership/transition checks.

## Security gaps and launch blockers

- Migration `0014` has not been applied to a live/staging database or exercised with distinct JWT roles. PostgreSQL syntax, grants, RLS policy interaction, triggers and Supabase role behavior must be verified before deployment.
- The in-memory API tests do not emulate RLS, SQL grants, trigger behavior, storage policies or auth email links.
- Full order/transport lifecycle, duplicate/concurrent inventory handling, provider matching and direct database authorization need integration tests.
- No independent security assessment, incident simulation, dependency vulnerability review or production penetration test is evidenced.
- Production CORS, domains, secure cookie flags, OAuth/email redirect allow-lists, secrets rotation, logs/alerts and provider quotas require actual account configuration.
- WhatsApp delivery events include a recipient phone and payload. Validate least data collection, retention, access and webhook payload minimization before activation.
- Storage buckets, signed URL expiry and object deletion behavior must be verified against the deployed Supabase project.
- No production deployment has been tested; controls described in source may not match the live environment.

## Nigeria Data Protection Act readiness

The application has a draft privacy notice, but cannot claim compliance with the Nigeria Data Protection Act 2023 or NDPC guidance. Before collecting real records, the operator should obtain qualified Nigerian privacy advice and document:

1. Data controller/processor identities, responsibilities and a functioning privacy contact.
2. Purposes and lawful bases for each collection, including farm location, account verification, images, government access and external AI/messaging.
3. Data minimization, transparent notices, consent/withdrawal where relied upon, and restrictions on secondary use.
4. Data-subject request handling (access, correction, objection, deletion and complaints) with an operational response owner.
5. Retention and deletion periods, including signed uploads, logs, backups and WhatsApp delivery records.
6. Processor contracts, security obligations, hosting locations and international-transfer assessment for Supabase, hosting, Gemini, Google and Meta.
7. Privacy impact/risk assessment where processing may create elevated risk; breach detection, escalation, notification and evidence procedures.
8. Role-based access approvals, staff training, audit retention, least-privilege review and periodic access recertification.

## Required verification before production

- Apply migrations to disposable staging, inspect resulting grants/policies, run cross-role and cross-user tests.
- Verify direct PostgREST access cannot bypass expected API restrictions.
- Test file type spoofing, oversize uploads, private-bucket reads, path traversal and signed-link expiration.
- Test authentication reset/verification links and cookies over HTTPS on the production origin.
- Verify rate limits and abuse monitoring against agreed operational needs.
- Confirm no secrets in Git history, build output, browser bundles, logs or error responses.
- Obtain privacy/legal, operations and project-owner approval.
