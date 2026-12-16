# GP-06 — Production migration plan

Three additive migrations. **None of this has been executed against production**, and this plan
is not authorization to execute it.

| Migration | Adds | Destructive? |
| --- | --- | --- |
| `0005-consent-and-privacy.sql` | `consent_policies`, `consent_records`, `consent_settings`; seeds policy version `2026-12-15` and the settings row | No |
| `0006-visitor-intelligence.sql` | `analytics_event_types` (13 rows), `visitors`, `visitor_sessions`, `analytics_events`, `lead_visitors`; additive nullable columns on `lead_attribution` | No |
| `0007-marketing-integrations.sql` | `marketing_integrations` (6 rows, all `disabled`), `marketing_deliveries`, `campaign_links` | No |

**No existing row is modified or deleted by any of the three.** No column is dropped, no column
changes type, and the new `lead_attribution` columns are nullable with no default backfill, so
existing attribution rows are untouched.

Schema after 0007: **43 tables, 2 views**, migration history `0001`–`0007`.

---

## 1. Before touching production

1. Confirm the target. Print the host and database name of `DATABASE_URL` and read it aloud
   against the intended production host. Every script in this repository that mutates data has
   its own local-target assertion; the production migration deliberately does not, which is why
   the check is a human one.
2. Take a fresh production backup with `npm run db:backup` against the production connection,
   and store it **outside the repository**.
3. Verify the backup restores: `npm run db:verify-restore` restores into a disposable local
   PostgreSQL cluster and checks tables, views, constraints, indexes, sequences and migration
   checksums. A backup that has not been restored is not a backup.
4. Confirm the application role's privileges are unchanged. These migrations need no new
   privilege and none should be granted.

## 2. Applying

```
npm run db:migrate
```

Applies pending migrations in order, recording a SHA-256 checksum per file in
`schema_migrations`. The runner refuses a file whose checksum no longer matches an applied
record, so an edited migration cannot be silently re-applied.

Expected output on a production database currently at 0004:

```
… 0005 consent-and-privacy applied
… 0006 visitor-intelligence applied
… 0007 marketing-integrations applied
```

Run it a second time. It must print "No pending migrations." — verified locally.

## 3. After applying

1. `npm run db:verify-restore` on a fresh post-migration backup. `EXPECTED_TABLES` is 43.
2. Spot-check that no existing data moved: lead count, reference codes, activities, follow-ups,
   notification records, published CMS records, administrator rows.
3. Confirm the seeded state: one current policy version, one settings row, 13 event types (3
   authoritative), 6 integrations all `disabled` with no credential and no public id.
4. Confirm the new tables are empty: `visitors`, `visitor_sessions`, `analytics_events`,
   `lead_visitors`, `marketing_deliveries`, `campaign_links`, and `consent_records`.

## 4. Rollback

There is no down-migration, and writing one is not recommended: dropping these tables after
visitors have recorded decisions would destroy the record that the decisions were made.

If the application must be rolled back, roll back the **application** and leave the schema in
place. The new tables are unused by GP-05 code paths; their presence is inert. If the schema
itself must be reverted, restore from the pre-migration backup — which is why step 1.3 above is
not optional.

## 5. First-run behaviour in production

* Until a policy version is marked current, every visitor is treated as undecided and nothing
  optional runs. Migration 0005 seeds one, so this is only a risk if it is later unpublished.
* All six integrations arrive `disabled`. No tag loads and no delivery is attempted.
* `MARKETING_LIVE_DELIVERY` must be left unset. Without it, even a destination set to `live`
  transmits nothing.
* The retention cleanup script is **not scheduled by anything**. Decide how it is invoked before
  the first retention bound is reached (the shortest default is 90 days, for delivery records).

## 6. Local evidence

| Check | Result |
| --- | --- |
| Applied into a disposable namespace first | all three clean |
| Applied to the owner's local database | `tables: 43, views: 2, migrations: 7` |
| Repeat run | "No pending migrations." |
| Pre-migration backup verified | 32 tables, 2 views, 32 PK / 43 FK / 10 unique / 49 check constraints, 72 indexes, 24 sequences, 4 checksums matching |
| Existing records after migration | `faqs 6, services 4, inquiries 2, activities 2, attribution 2, process_steps 4` — unchanged |
