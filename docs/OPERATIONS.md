# Operations, Monitoring, Backup and Recovery

## Current operational status

Vercel/Render/Supabase deployment configuration is prepared, but no production service, domain, alerting destination, backup schedule or recovery drill has been configured or verified. The API provides `GET /health` (liveness/configuration flags) and `GET /ready` (database connectivity); neither is proof that external integrations work.

## Deployment health checks

- Configure Render health check `/health` and readiness `/ready`; use provider alerting for repeated failures and restarts.
- Check `/ready` after database changes and alert on persistent non-2xx responses.
- Treat Gemini, Maps and WhatsApp availability separately from API liveness. Check integration-specific safe error rates and provider status.
- Do not log passwords, tokens, service-role keys, message bodies, farmer documents or full personal data.

## Logging and monitoring to configure

- Centralize structured API logs with access restricted by operator role and a documented retention period.
- Monitor API request rate, latency, HTTP 5xx/429, database query failures, storage capacity, CPU/memory and provider quota/error rates.
- Alert on failed sign-in spikes, authorization denials indicating abuse, webhook signature failures, repeated upload rejection and backup/restore failures.
- Correlate requests with a non-sensitive request ID; never use access tokens or personal identifiers as log correlation keys.
- Confirm ownership, escalation schedule, incident channel and response time before inviting pilot users.

## Backups

1. Confirm the production Supabase plan's backup/PITR features, schedule, retention and restore process in the provider console.
2. Set approved recovery objectives (RPO/RTO) with the project owner; do not invent targets.
3. Restrict backup/export credentials and storage; encrypt exports and record access.
4. Include database, storage objects, auth configuration and deployment settings in the recovery plan where supported.
5. Perform and document a restore into an isolated environment before launch and on an approved recurring schedule.

No backup entitlement, configured schedule, backup, restore or recovery objective has been verified for this repository.

## Recovery runbook outline

1. Declare incident and identify incident lead; preserve relevant audit/log evidence.
2. Determine affected service/data, stop unsafe writes or revoke affected credentials as needed.
3. Restore database and storage to an approved point in an isolated project.
4. Validate migrations, role permissions, row counts and application health without exposing records.
5. Obtain operator approval before switching traffic; communicate service status through an approved channel.
6. Rotate affected credentials, document recovery time/data loss and complete a post-incident review.

## External service failure handling

- API proxy reports a temporary unavailable response rather than leaking upstream details.
- Gemini/Maps/WhatsApp credentials are optional in development and must not be presented as live when absent.
- Users should retain the ability to view and manage locally stored records when an optional provider fails.
- Do not retry non-idempotent messages or transactions blindly; use request IDs/idempotency before enabling automated retries.
- Log a safe provider error class and alert on sustained failures; never log raw secrets or unredacted provider payloads.

## Operations that remain

- Choose production regions and providers with privacy/legal review.
- Configure error monitoring, log sinks, storage alerts, backup policy, recovery objectives and incident contacts.
- Set up integration failure alerts and test webhook retries/duplicates.
- Conduct load/performance checks for agreed pilot volume and slow/mobile network scenarios.
