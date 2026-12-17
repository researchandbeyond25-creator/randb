# GP-04 — Database migration register

Every schema change GP-04 made, what it did, and how it was verified.

**Target used for this work:** the local development database, `127.0.0.1:5432/research_and_beyond`,
reached as the application role `rb_user`. No production database was contacted, read or
written at any point in GP-04 or GP-04A.

**Last updated:** 14 December 2026, by GP-05. **Four** migrations are now applied — see §2C
for `0004-lead-management` — and the restore gate that §5 previously left open is closed,
see §5. The expected table count is now **32**, not 28.

---

## 1. The migration runner

GP-04 introduced a numbered migration runner, because the project previously had only a
baseline schema script and there was no record of what had been applied where.

- `db/migrations/NNNN-name.sql` — one file per change, applied in order.
- `npm run db:migrate` — applies anything pending, each file in its own transaction.
- `schema_migrations (version, name, checksum, applied_at)` — what has run.

The checksum is a SHA-256 of the file's text, normalised for line endings. The runner
compares it on every run and reports **drift** if an already-applied file has since been
edited. This is why an applied migration file is never edited afterwards, not even its
comments: see §6.

Verification:

```
$ npm run db:migrate
✔ Baseline schema is up to date.
✔ No pending migrations.
✔ Database is up to date.
```

`schema_migrations` holds twelve rows:

| Version | Name | Checksum | Applied | Batch |
| --- | --- | --- | --- | --- |
| `0001` | `cms-foundation` | `327b7d96dbe598b8` | 2026-12-11 | GP-04 |
| `0002` | `process-steps` | `ca03f8fd310f688a` | 2026-12-11 | GP-04 |
| `0003` | `media-derivatives` | `c757c181c736b000` | 2026-12-12 | GP-04A |
| `0004` | `lead-management` | `6fb6eed436f06fe4` | 2026-12-12 | GP-05 |
| `0005` | `consent-and-privacy` | `5c0696d83790bbcc` | 2026-12-14 | GP-06.1 |
| `0006` | `visitor-intelligence` | `b407a773b52a7408` | 2026-12-14 | GP-06.2 |
| `0007` | `marketing-integrations` | `245aa0b8111bddf4` | 2026-12-14 | GP-06.3 |
| `0008` | `identity-and-authorization` | `3b43f1f20d751529` | 2026-12-16 | GP-07.4 |
| `0009` | `communication-and-notifications` | `095bcd1be687afbd` | 2026-12-16 | GP-07.3 |
| `0010` | `seo-and-redirects` | `f73eab74e79e2a17` | 2026-12-16 | GP-07.2 |
| `0011` | `rate-limits-and-operations` | `490328855a00fc91` | 2026-12-16 | GP-07.5 |
| `0012` | `communication-activity-type` | `244bc62f643464af` | 2026-12-17 | GP-07.3 |

All twelve were re-run after being applied: "Database is up to date", no checksum drift.

**GP-08.1 added no migration, and `0013` is unused.** The hybrid dashboard policy needed one new
*permission*, `dashboard.company_metrics`, and a permission is a row in `admin_permissions`
written by `scripts/sync-access.mjs` from `db/access-registry.json` — not a schema change. The
permission key deliberately fits the existing `admin_permissions_key_shape` CHECK
(`group.action`, one dot) rather than relaxing a constraint to accommodate a longer name: a
CHECK loosened to fit a label is a CHECK that stops meaning anything. The final release
migration for Campaign Ready Release v1.0 is therefore `0012`, and the next batch that needs a
schema change takes `0013`.

**Schema totals after 0012: 58 tables, 2 views** (43 after 0007; GP-07 adds 15).
`scripts/db-verify-restore.mjs` carries 58 as its expected table count for that reason. The GP-06 migrations are described in
`GP-06-PRODUCTION-MIGRATION-PLAN.md`; the tables they add are documented in
`GP-06-VISITOR-INTELLIGENCE-DATA-MODEL.md` (0006), `GP-06-CONSENT-AND-PRIVACY-SPEC.md` (0005)
and `GP-06-ADVERTISING-INTEGRATION-SPEC.md` (0007). None of the three modifies or deletes an
existing row; the only change to an existing table is a set of additive nullable columns on
`lead_attribution`.

### The five GP-07 migrations

| Version | Adds | Touches existing tables |
| --- | --- | --- |
| `0008` | `admin_roles`, `admin_permissions`, `admin_role_permissions`, `admin_audit_log` | additive nullable columns on `admins` (`role_id`, `disabled_at`, `session_epoch`, `last_login_at`, `created_by`, `full_name`); the existing administrator is moved into the owner role **by lowest id**, never by a name or email |
| `0009` | `email_templates`, `email_template_revisions`, `lead_communications`, `admin_notifications`, `admin_notification_reads` | none — `lead_notifications` from 0004 is read, not replaced |
| `0010` | `seo_defaults`, `seo_pages`, `url_redirects`, `url_redirect_revisions` | additive nullable SEO columns on `services`, `products`, `projects`, `case_studies` |
| `0011` | `rate_limit_buckets`, `retention_policies` | none |
| `0012` | nothing | widens the `lead_activities_type_valid` CHECK by exactly one value, `communication_sent` |

All five are additive. None drops a column, table or constraint; none deletes or rewrites an
existing row; none grants a privilege to the application role. Each was applied after a fresh
backup and a verified restore, and each was re-run to confirm the no-op path. The guard
triggers that 0008 installs (`admins_last_owner_guard`, `admin_roles_owner_guard`,
`admin_audit_no_update`, `admin_audit_no_delete`) are part of the schema, so a restored copy
enforces them too — the restore verification checks for them by name.

> Applied locally only. No production database has been contacted.

---

## 2. Migration 0001 — `cms-foundation`

**Additive only.** It creates tables, adds columns and creates views. It drops nothing,
renames nothing, and rewrites no pre-existing row except as described in §3. Every
statement is guarded (`IF NOT EXISTS`, `ADD COLUMN IF NOT EXISTS`), so the file is safe
to re-run against a database that already holds part of it.

### 2.1 New tables (19)

| Table | Holds |
| --- | --- |
| `media_assets` | Every website image, document and approved external video |
| `cta_definitions` | Reusable buttons: label, style, and a validated destination |
| `service_categories` | Grouping for services |
| `products` | Software, tools and reusable solutions |
| `projects` | Completed work |
| `case_studies` | Evidence-based accounts of a project, or independent research |
| `industries` | Sectors served |
| `technology_groups` | Named groups in the technology matrix |
| `technologies` | Individual tools, each belonging to a group |
| `why_us_points` | Reasons to choose Research & Beyond |
| `team_members` | People, for the About section |
| `capabilities` | The three business pillars |
| `announcements` | The announcement bar |
| `hero_content` | Single row: the homepage hero |
| `nav_items` | Header, footer and legal menus |
| `footer_config` | Single row: footer wording and social links |
| `final_cta` | Single row: the closing call to action |
| `homepage_sections` | The page builder's stored order, visibility and properties |
| `page_publications` | Whether the homepage layout itself is published |

### 2.2 New views (2)

| View | Answers |
| --- | --- |
| `published_media` | Which media ids a public visitor is allowed to fetch |
| `media_usage` | Which records reference a given asset, across every table |

Both are derived from the live data every time they are read. Neither stores a flag, so
neither can drift out of step with what is actually published. `published_media` is a
`UNION` over the published snapshots only — a draft's media is therefore not in it.

### 2.3 Altered table (1)

`services` gained 21 columns, all with defaults, none replacing an existing column:

`slug`, `category_id`, `title_bn`, `title_en`, `detail_bn`, `detail_en`,
`deliverables_bn`, `deliverables_en`, `cover_media_id`, `related_service_ids`,
`is_featured`, `primary_cta_id`, `seo_title_bn`, `seo_title_en`, `seo_description_bn`,
`seo_description_en`, `seo_canonical`, `seo_og_media_id`, `seo_noindex`, `published_at`,
`published_snapshot`.

The service's existing `title`, `description`, `icon`, `sort_order` and `is_active`
columns are untouched, and `is_active` remains the single switch that decides whether a
service is on the website. The inquiry relationship is unchanged.

---

## 2A. Migration 0002 — `process-steps`

**GP-04A FIX-04. Additive only.** It creates one table and seeds it. Nothing existing is
altered or dropped, so it is safe to apply to a database that is already serving.

The "How it works" steps were the last section of the homepage whose wording was compiled
into the application — they lived in `src/lib/i18n.ts`, so changing a word meant a code
change and a deployment. They are now owner content.

| Object | Detail |
| --- | --- |
| New table | `process_steps` — `title_bn`, `title_en`, `text_bn`, `text_en`, `status`, `sort_order`, `published_at`, `published_snapshot`, `created_at`, `updated_at` |
| New index | `process_steps_published_idx` on `(status, sort_order)`, partial, published rows only |
| Rows seeded | 4 — the four existing steps, both languages, **verbatim** |

The table is a deliberate copy of `why_us_points`: same bilingual pair, same publication
lifecycle, same ordering. That is the point — it joins the existing entity architecture
rather than adding a second one, so the generic list screen, the generic editor, the
draft/published snapshot rule, the preview and the publish controls all apply to it with
no new admin code.

Two properties of the seed worth recording:

- It is seeded **as published, with the snapshot filled**, so the public page shows
  exactly what it showed before the migration ran.
- It is guarded on the table being empty, not per row. A per-row `ON CONFLICT` would
  resurrect a step the owner had since deleted, every time the migration was re-run.

The snapshot is built from the row itself (`to_jsonb(process_steps) - 'published_snapshot'`)
rather than repeated by hand, so the two cannot disagree and the expression stays correct
if a column is added later.

**Verified by GP-04A-R:** all four steps match the pre-migration dictionary byte-for-byte
in both languages, compared against `git show 6cca45f:src/lib/i18n.ts`. See
`GP-04A-HARDENING-REPORT.md` §6.

---

## 2B. Migration 0003 — `media-derivatives`

**GP-04A FIX-02. Additive only.** One column on one table, plus its check constraint.

| Object | Detail |
| --- | --- |
| New column | `media_assets.derivatives` — `JSONB NOT NULL DEFAULT '[]'::jsonb` |
| New constraint | `media_assets_derivatives_is_array` — `CHECK (jsonb_typeof(derivatives) = 'array')` |

Shape: `[{ "w": 480, "h": 270, "key": "media/products/ab12…-480w.webp", "bytes": 18244 }]`

The renditions are recorded here rather than inferred from a filename convention, because
a convention would have the delivery route guess at objects that may not exist and issue a
storage lookup per guess. One column answers "which widths does this asset have, and under
which key" in the row that is already being read.

Why it is safe:

- The default makes every existing row valid with **no backfill**.
- No view depends on `media_assets.*`, so adding a column cannot change what
  `published_media` or `media_usage` return. Both were re-read afterwards and are
  unchanged.
- Assets uploaded before the migration keep an empty array and are served exactly as
  before. No backfill is attempted on purpose: re-encoding an owner's existing files is a
  content change, and content changes are the owner's to make.

**Applied** 2026-12-12 15:40:09, against a pre-migration backup taken the same minute
(`research_and_beyond-2026-12-12T15-39-58-594Z.dump`). Re-run twice afterwards: no pending
work, no checksum drift.

---

## 2C. Migration 0004 — `lead-management`

**GP-05. Additive only.** The largest migration since 0001, and the first to extend
`inquiries`. Full detail — every column, constraint, index and design decision — is in
`GP-05-CRM-DATA-MODEL.md`; this section records it as a migration.

| Object | Count | Detail |
| --- | --- | --- |
| New columns on `inquiries` | 23 | Lifecycle (7), ownership and priority (3), qualification (6), what the lead is about (4), source (2), follow-up (1) |
| New `CHECK` constraints on `inquiries` | 9 | Stage, priority, intent, interest pairing, source, score range, score source, override-needs-a-reason, qualification-is-an-object |
| New indexes on `inquiries` | 6 | Stage, assigned, unassigned, follow-up date, source, interest |
| New tables | 4 | `lead_activities`, `lead_tasks`, `lead_attribution`, `lead_notifications` |
| New indexes on those tables | 8 | Including two unique ones that enforce "at most once" |
| Backfill statements | 3 | §2C.2 |

Nothing is dropped, renamed, truncated or reseeded. Every statement is `IF NOT EXISTS` /
`DROP CONSTRAINT IF EXISTS` first, so the file is safe to re-run.

### 2C.1 Why `inquiries` was extended rather than a `leads` table added

The brief forbids maintaining competing Inquiry and Lead pipelines. A second table would
have meant a join on every public submission, an orphan risk on every delete, and two
records that could disagree about the same customer. The reference code, the customer's
own words, the attachments and the GP-01–GP-04A protections already live on `inquiries`.

`inquiries.status` is kept and is now written **only** as a projection of `stage`, by
`legacyStatusFor()` in `src/lib/crm/lifecycle.ts`, in the same statement as the stage. To
make that true rather than aspirational, the one server action that could write `status`
on its own — `updateInquiry` — was removed.

### 2C.2 What it wrote to existing rows

1. **`stage` from `status`**, only where `stage_changed_at IS NULL AND stage = 'new'`:
   `pending → new`, `in_review → qualifying`, `completed → closed_unspecified`.
   `closed_unspecified` claims neither a win nor a loss, because the old schema could not
   express the difference. It is not selectable in the UI.
2. **One `lead_attribution` row per inquiry, `provenance = 'unknown'`**, `captured_at` =
   the inquiry's `created_at`. Not `'direct'`: these leads arrived before the website
   captured attribution, and the two are different claims.
3. **One `inquiry_received` activity per inquiry**, dated `created_at`, plus a **copy** of
   any non-empty `admin_note` as a hand-written `note_added` activity. The `admin_note`
   column is left in place — a copy is additive, a move is not.

**No qualification, attribution or conversion was inferred for any existing row.**
`converted_at`, `qualified_at` and `first_contacted_at` are `NULL` on every pre-GP-05 lead,
because those dates were never recorded and an invented one would corrupt every metric
built on it.

### 2C.3 Verification

Applied 2026-12-12 17:17:34 against a pre-migration backup taken the same session, then
re-run: no pending work, no checksum drift.

Independently verified in a **throwaway schema** (`zz_gp05_verify_<random>`, reached with
`?options=-c search_path=…`, dropped with `CASCADE` afterwards) into which the baseline and
all four migrations were applied from empty: **26 of 26 checks passed**, including that the
real local data was untouched (`public.inquiries` 2 → 2, no synthetic rows left). A separate
database was not used because the application role deliberately has no `CREATEDB` right.
The check list is in `GP-05-CRM-DATA-MODEL.md` §8.

### 2C.4 Local state after 0004

| | Before | After |
| --- | --- | --- |
| Tables | 28 | **32** |
| Views | 2 | 2 |
| `inquiries` rows | 2 | 2 — unchanged, both now carry a stage |
| `lead_attribution` rows | — | 2, both `unknown` |
| `lead_activities` rows | — | 2, both `inquiry_received`, backfilled |
| `lead_tasks`, `lead_notifications` | — | 0 |

`EXPECTED_TABLES` in `scripts/db-verify-restore.mjs` was raised from 28 to 32 to match.
Running the verifier against a dump taken **before** 0004 will therefore report
`expected 32, found 28` — which is the check working.

---

## 3. Data the migration wrote to existing rows

Two backfills, both additive, both necessary for existing content to keep working:

1. **Service slugs.** Each existing service received a slug derived from its title, so
   the new `/services/<slug>` route can address it. Where two titles produced the same
   slug, the row id was appended. No other service value was changed.

2. **Service snapshots.** Each service that was already live (`is_active = true`)
   received a `published_snapshot` of exactly its current values, and a `published_at`.
   Without this, the moment the public site started reading snapshots, every existing
   service would have vanished from the homepage. With it, the website showed exactly
   what it showed before.

Verified afterwards: the four services the owner had entered are still present, still
active, and still rendered on the homepage; the four slugs now resolve to detail pages
and appear in the sitemap.

---

## 4. Existing data preservation

Counts taken after all GP-04 and GP-04A work, verification runs and test-data removal:

| Table | Rows | Note |
| --- | --- | --- |
| `services` | 4 | The owner's own services, unchanged |
| `testimonials` | 4 | Unchanged |
| `faqs` | 6 | The owner's six, unchanged (`created_at = updated_at` on every row). Two inactive test-residue rows were deleted 12 Dec 2026 under owner authorisation — `GP-04A-HARDENING-REPORT.md` §10 — and a third, id 34, left behind by a flaky run of the same GP-03 CRUD spec on 13 Dec, was removed during GP-05's final verification on the same marker-guarded basis — `GP-05-IMPLEMENTATION-REPORT.md` §3 |
| `process_steps` | 4 | Seeded by migration 0002 from the previous hard-coded wording, verbatim |
| `inquiries` | 2 | Unchanged through GP-04, GP-04A and GP-05. No inquiry was edited or deleted; GP-05 added columns and a stage to each, and read them to verify the mapping |
| `admins` | 1 | Unchanged; the existing credentials were used, never printed |
| `lead_activities` | 2 | Created by migration 0004's backfill — one `inquiry_received` per inquiry |
| `lead_attribution` | 2 | Created by migration 0004's backfill — one row per inquiry, `provenance = 'unknown'` |
| `lead_tasks` | 0 | Awaiting owner use |
| `lead_notifications` | 0 | Awaiting a submission with SMTP configured |
| `products` | 0 | Awaiting owner content |
| `projects` | 0 | Awaiting owner content |
| `case_studies` | 0 | Awaiting owner content |
| `media_assets` | 0 | Awaiting owner content |

No table was reset, reseeded or truncated at any point.

---

## 5. Backup and verified restore

> **Superseded.** This section previously recorded that restoring the dump was *not*
> proved, because verifying a restore appeared to need a role with `CREATEDB` and the
> application role deliberately has neither that nor `SUPERUSER`. GP-04A FIX-01 removed
> the need for such a role: the verifier creates its own throwaway cluster. The restore
> is now proved, and no privilege was granted to `rb_user`.

### Taking a backup

`npm run db:backup` takes a private backup with `pg_dump -Fc`. It refuses to run against
any host that is not explicitly local or explicitly declared isolated, so it cannot be
pointed at production by accident.

- Destination: `%LOCALAPPDATA%/ResearchAndBeyond-v2/db-backups`, **outside the
  repository**, as the brief requires.
- Latest backup: `research_and_beyond-2026-12-12T16-17-05-697Z.dump`, 111.6 KiB, custom
  format, taken after all three migrations.

### Verifying a restore

`npm run db:verify-restore` proves the dump restores. It does **not** connect to the
source database at all — it reads a dump file:

1. `initdb` creates a whole throwaway PostgreSQL cluster in a temporary directory, with
   trust authentication and bound to a free loopback port, so it holds no credential and
   is reachable from nowhere else.
2. `pg_restore` restores the dump into it.
3. It inspects the result (below).
4. It stops the cluster and deletes it.

The application role is never used and never needs a privilege it does not have. There is
no `RB_VERIFY_ADMIN_URL`, no superuser password, and nothing to write into `.env`.

### What the latest run proved

| Check | Result |
| --- | --- |
| `pg_restore` | completed, no error, no notices |
| Tables | 28 — the 27 from 0001 plus `process_steps` from 0002 |
| Views | `media_usage`, `published_media`, both queryable |
| Constraints | 28 primary key, 34 foreign key, 10 unique, 28 check |
| Indexes | 54 |
| Sequences | 21, each at or past its table's maximum id |
| Migration history | all three rows, checksums matching §1 |
| Media rendition column | `media_assets.derivatives` jsonb present, array-only constraint present |
| Process steps | 4 rows, every one with its published snapshot |
| Published snapshots | 4 of 4 active services; one snapshot read back and matched its live row |
| Representative content | 8 FAQs, 4 testimonials, 2 inquiries, 1 inquiry file |
| Repeat-run safety | no pending work, no checksum drift |
| Teardown | cluster stopped and removed; no leftovers in `%TEMP%` |

The expected table count is an explicit constant in `scripts/db-verify-restore.mjs`, not
a figure derived from the dump. The check exists to notice a restore that produces a
different schema from the one the release expects, and a self-derived number could not
notice anything. Raise it when a migration adds a table.

**Still open: production.** Everything above concerns the local development database.
Restoring a production backup into a disposable environment remains a separate release
gate — see `GP-04-PRODUCTION-MIGRATION-PLAN.md`.

---

## 6. A correction the migration file does not carry

The header comment of `0001-cms-foundation.sql` states that
`updated_at > published_at` means "has unpublished changes". That rule was implemented
and then found to be wrong in two directions:

- An edit made within one second of publishing was reported as *no* change.
- A save that altered nothing was reported as a change.

It has been replaced by an exact comparison of the draft against its own snapshot in
SQL (`unpublishedChangesSql` in `src/lib/cms/publish.ts`), which has no timing window.

The migration file was **not** edited to match, because its checksum is recorded in
`schema_migrations` and editing it — even a comment — would be reported as schema drift
on every subsequent run. The file is a record of what was applied, not of what the code
currently does. The authoritative description of the rule is the comment on
`unpublishedChangesSql`.

---

## 7. Rollback position

No migration in GP-04 or GP-04A is destructive, so there is nothing that must be rolled
back to recover the previous behaviour. 0002 adds a table, 0003 adds a column with a
default; dropping either would discard owner content rather than restore anything. If the CMS had to be switched off, the public site would
need a code change, not a schema change: the new tables would simply go unread.

A reversing migration is deliberately **not** provided. Writing one would mean dropping
tables that by then hold the owner's own content, and a script that can do that is a
worse risk than the absence of one.
