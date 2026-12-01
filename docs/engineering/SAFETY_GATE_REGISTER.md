# Engineering Safety Gate Register

## SG-RESTORE-01 — Isolated PostgreSQL restoration and reconciliation

- Status: **BLOCKED / DEFERRED BY OWNER**
- Source: Batch 01.01-A
- Blocker: local application database role lacks `CREATEDB`; privilege escalation is prohibited.
- Existing backup readability: verified.
- Actual PostgreSQL restore: not verified.
- Required completion: before Batch 01.05 begins.
- Approved resolution path: separately authorized DBA-created disposable database or approved isolated PostgreSQL environment.
- Existing application database mutation: prohibited.

## Other deferred gates

- Initial Git staging and commit: deferred; explicit authorization required.
- Git remote configuration and push: deferred.
- Real PostgreSQL integration testing: pending an approved isolated test database.
- Recurring and off-device backup policy: pending infrastructure work.
