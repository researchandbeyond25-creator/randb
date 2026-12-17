# GP-07 — Production migration plan

Five additive migrations. **None of this has been executed against production**, and this
plan is not authorization to execute it.

| Migration | Adds | Destructive? |
| --- | --- | --- |
| `0008-identity-and-authorization.sql` | `admin_roles` (6 preset rows), `admin_permissions`, `admin_role_permissions`, `admin_audit_log`; additive nullable columns on `admins`; triggers and guards | No |
| `0009-communication-and-notifications.sql` | `email_templates` (3 inactive rows), `email_template_revisions`, `lead_communications`, `admin_notifications`, `admin_notification_reads` | No |
| `0010-seo-and-redirects.sql` | `seo_defaults` (1 row), `seo_pages` (8 rows), `url_redirects`, `url_redirect_revisions`; additive nullable SEO columns on the four entity tables | No |
| `0011-rate-limits-and-operations.sql` | `rate_limit_buckets`, `retention_policies` (8 disabled rows) | No |
| `0012-communication-activity-type.sql` | widens the `lead_activities.type` CHECK by one value | No |

**No existing row is modified or deleted by any of the five**, with one deliberate exception
recorded below. No column is dropped, no column changes type, and every new column is
nullable or has a default, so existing rows are untouched.

Schema after 0012: **58 tables, 2 views**, migration history `0001`–`0012`.

### The one existing-row change

Migration 0008 sets `admins.role_id` for the existing administrator with the **lowest id**,
making that account the owner. This is the only UPDATE to pre-existing data in the batch. It
selects the account by id — never by name, never by email, never by anything supplied in a
form. On the production database this must be checked first:

```sql
SELECT id, email, name, created_at FROM admins ORDER BY id;
```

Confirm that the lowest-id account is the intended owner **before** applying 0008. If it is
not, stop: assigning the owner role to the wrong account is the one mistake in this batch
that is awkward to undo, because the last-owner guard then protects the wrong row.

### The widened CHECK

Migration 0012 drops and recreates `lead_activities_type_valid` with one extra value,
`communication_sent`. Dropping and recreating a CHECK removes no row and rejects nothing that
was previously accepted; the existing values are repeated verbatim in the new constraint.

---

## 1. Before touching production

1. **Confirm the target.** Print the host and database name of `DATABASE_URL` and read it
   against the intended production host. Every script here that mutates data asserts a local
   target; the production migration deliberately does not, which is why this check is a human
   one.
2. **Back up.** `npm run db:backup` against the production connection, stored **outside the
   repository**.
3. **Verify the backup restores.** `npm run db:verify-restore <dump>` restores into a
   disposable local PostgreSQL cluster and checks tables, views, constraints, indexes,
   sequences, sequence positions and migration checksums. A backup that has not been restored
   is not a backup. `EXPECTED_TABLES` is **58** after this batch.
4. **Confirm the application role's privileges are unchanged.** These migrations need no new
   privilege and **none should be granted**. They create tables, indexes, triggers and
   functions in the role's own schema, which needs no SUPERUSER and no CREATEDB.
5. **Check the owner account** as described above.

## 2. Applying

```
npm run db:migrate
npm run db:access
```

`db:migrate` applies pending files in order, recording a SHA-256 checksum per file; the
runner refuses a file whose checksum no longer matches an applied record, so an edited
migration cannot be silently re-applied.

`db:access` (`scripts/sync-access.mjs`) synchronises `db/access-registry.json` into
`admin_permissions` and the preset role grants. **It must be run after 0008**, or no
permission exists and every admin route denies every request. It is idempotent.

Expected output on a production database currently at 0007:

```
… 0008 identity-and-authorization applied
… 0009 communication-and-notifications applied
… 0010 seo-and-redirects applied
… 0011 rate-limits-and-operations applied
… 0012 communication-activity-type applied
```

Run both a second time. `db:migrate` must print that the database is up to date;
`db:access` must report the same 37 permissions with no change. Verified locally, twice, in a
disposable namespace and on the development database.

## 3. After applying

1. `npm run db:verify-restore` on a fresh post-migration backup.
2. **Confirm the owner.** Exactly one active administrator holds a role with `is_owner`:
   ```sql
   SELECT a.id, a.email, r.key FROM admins a JOIN admin_roles r ON r.id = a.role_id WHERE r.is_owner;
   ```
3. **Confirm the guards bite.** On a *copy*, not on production, confirm that demoting or
   disabling the last owner is refused. `tests/security/gp07-authorization.test.ts` does this
   against a disposable namespace; do not run it against production.
4. **Spot-check that no existing data moved**: lead count, reference codes, activities,
   follow-ups, notification records, published CMS records, consent policy version, marketing
   integrations all still `disabled`.
5. **Confirm the seeded state**: 6 roles, 37 permissions, 3 email templates all **inactive**,
   1 `seo_defaults` row, 8 `seo_pages` rows, 0 redirects, 8 retention policies all
   **disabled**.
6. **Sign in.** The owner's existing password and session still work: 0008 does not touch
   `password_hash`, and a session cookie without an `epoch` claim reads as epoch 0, which
   matches a fresh account's `session_epoch`.

## 4. Rollback

There is no down-migration, by project convention. Rollback is **restore the pre-migration
backup**, which is why step 3 of §1 is not optional.

If a partial failure occurs mid-batch, each migration file is applied in its own transaction,
so the failed one leaves nothing behind; fix the cause and re-run `db:migrate`, which
continues from the last applied version.

## 5. What this plan does not authorise

Executing any of it. Contacting production infrastructure of any kind. Rotating credentials.
Deploying the application. Enabling live sending (`COMMS_LIVE_SEND`). Activating any
advertising integration. Those are separate decisions, each with its own gate in
`scripts/cloud-preflight.mjs`.
