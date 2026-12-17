# GP-08.4 / GP-08.5 — Production Migration and Rollback Plan

**Stage gates:** GP-08.4 (rehearsal, isolated) and GP-08.5 (production migration). **Neither has
been executed.** No production database was contacted while writing this plan. GP-08.5 requires
its own explicit authorization after GP-08.4's rehearsal has succeeded.

Reuses, rather than repeats: GP-04-PRODUCTION-MIGRATION-PLAN.md, GP-05-PRODUCTION-MIGRATION-PLAN.md,
GP-06-PRODUCTION-MIGRATION-PLAN.md and GP-07-PRODUCTION-MIGRATION-PLAN.md hold the per-batch
detail for `0001`–`0012`: what each migration creates, its checksum and its verification query.
This document is the **sequence** that applies them to a production database whose real state is
not yet known.

---

## 1. The production baseline is unknown until it is read

Do **not** assume `0001`–`0007` are already applied. Earlier batches planned production
migrations; whether each was executed is not established by this repository, and a plan that
assumes a baseline will either skip a migration or fail at the first object that already exists.

The release therefore covers **every committed migration, `0001` through the final release
migration**, and the pending set is *determined*, not assumed:

```sql
-- read-only
SELECT version, name, checksum, applied_at FROM schema_migrations ORDER BY version;
```

If `schema_migrations` does not exist, the baseline is an empty database and the pending set is
all of them. The migration runner (`scripts/migrate.mjs`) is written for exactly this: it applies
only what is missing, records a SHA-256 checksum per migration, and refuses to proceed when an
applied migration's checksum no longer matches the file.

**Final release migration for Campaign Ready Release v1.0: `0012`.** GP-08.1 added no migration —
the new `dashboard.company_metrics` permission is a *row* in `admin_permissions`, written by
`scripts/sync-access.mjs` from `db/access-registry.json`, and needed no schema change. `0013` is
therefore unused and the next batch to need a schema change takes it.

## 2. GP-08.4 — rehearsal, in an isolated environment

| # | Step | Detail |
| --- | --- | --- |
| 4.1 | Take a **fresh** production backup | Aiven on-demand backup, or `scripts/db-backup.mjs` pointed at production with read-only intent. Record its identifier and size |
| 4.2 | Restore it into an isolated environment | A disposable loopback-only cluster, exactly as `scripts/db-verify-restore.mjs` does locally — never into production, never into the owner's working database |
| 4.3 | Record the restored baseline | Applied migrations, table/view/constraint/index/sequence counts, owner role and active owner count, permission and grant counts, row counts of the business tables |
| 4.4 | Rehearse the pending migrations | `npm run db:migrate` against the restored copy, then **again**, to prove the second run is a no-op with no checksum drift |
| 4.5 | Rehearse the registry sync | `npm run db:access` — it must report the registry's permission count and leave edited roles alone. It deletes rows for permissions the code no longer checks, which is intended; confirm the deletion set is empty or expected |
| 4.6 | Verify integrity on the migrated copy | Exactly one owner role and at least one active owner; the four guard triggers present by name; the audit table still refusing an UPDATE; a representative report query answering; the dashboard's scoped and company-wide figures both answering (GP-08.1) |
| 4.7 | Verify application compatibility | Run the frozen build against the migrated copy on a loopback port and open the dashboard, a lead, a report and the SEO workspace |
| 4.8 | Remove the isolated environment | The cluster is disposable and is removed; the backup is kept |

A rehearsal that cannot be completed is a stop condition, not a reason to migrate production
"carefully".

## 3. GP-08.5 — production migration, once authorized

1. Confirm GP-08.3 is complete (`CREDENTIALS_ROTATED_VERIFIED=true`, preflight passing).
2. Re-read the production migration history and **re-confirm** the pending set has not changed
   since the rehearsal.
3. Take another fresh production backup immediately before touching anything, and record it.
4. Announce the maintenance window. The application is unavailable, or read-inconsistent, while
   schema changes apply.
5. Apply **only** the verified pending migrations: `npm run db:migrate` with the production
   environment. No manual SQL, no partial application, no editing of a migration file.
6. Run `npm run db:access` to write the permission registry rows, including
   `dashboard.company_metrics`.
7. Re-run the migration command: it must report no pending work and no checksum drift.
8. Verify post-migration integrity with the §2.6 checks, against production, read-only.
9. Record: the applied versions, their checksums, counts before and after, and the backup
   identifier from step 3.

## 4. Application and schema compatibility

| Direction | Is it safe? | Why |
| --- | --- | --- |
| New application, old schema | **No** | The release reads tables that `0008`–`0012` create (roles, permissions, notifications, SEO, redirects, rate limits). Deploying the new build before migrating gives 500s |
| Old application, new schema | **Mostly yes, and this is the rollback path** | `0001`–`0012` are additive: new tables and columns, no destructive change to what earlier batches read. An older build ignores what it does not know about |
| Therefore the order is | **migrate first, then deploy** | And the rollback is "revert the application", not "revert the database" |

## 5. Rollback boundaries — stated plainly

**Reverting the application source does not reverse a database change.** There is no down
migration in this system, by design: a generated reverse migration that drops tables is a data
loss tool wearing a safety label.

| If this fails | Roll back by | Boundary |
| --- | --- | --- |
| A migration errors part-way | The runner applies each migration in a transaction, so that migration is rolled back; earlier ones stay applied. Re-read the history and decide from the actual state | Do not re-run by hand |
| The migrated schema is wrong | Restore the step-3 backup into a new database and repoint the application, rather than editing the live schema | Accepts the loss of anything written since the backup |
| The new build misbehaves after a successful migration | Redeploy the previous application commit. The additive schema tolerates it | Any **new** data written by the new build into new tables stays, unread |
| Data was deleted or overwritten | Restore from backup. This is a data incident, not a rollback | Point-in-time recovery depends on Aiven's retention window, recorded at GP-08.2 §8 |

## 6. Stop conditions

Stop, and report, if: a checksum mismatch appears for any applied migration; the production
baseline differs from the rehearsed baseline; `schema_migrations` shows a version the repository
does not contain; the owner role or the active owner count is not exactly one and at least one;
a guard trigger is missing after migration; or a fresh backup cannot be taken. None of these is
a case for pressing on.

---

GP-08.4 authorizes nothing beyond itself. GP-08.5 requires the owner's explicit authorization,
given after the rehearsal's recorded result — and GP-08.6 (deployment) is a separate gate again.
