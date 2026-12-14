# GP-05 — Production migration plan

**Nothing in this plan has been executed.** GP-05 was authorised for the local development
database only, and the authorisation explicitly excluded production database contact,
migration or writes, production R2 contact, deployment and Git push. This document is the
request for approval, not a record of work done.

The production database is the Aiven-managed PostgreSQL instance in Singapore. The production
object store is the private Cloudflare R2 bucket. **Both are untouched by GP-05.**

This plan **supersedes nothing** in `GP-04-PRODUCTION-MIGRATION-PLAN.md` — it assumes it.
Migrations 0001–0003 are still unapplied in production. If they are applied in the same
window, do that plan first, confirm it, and only then continue here.

**Last updated:** 14 December 2026, by GP-05. There are now **four** migrations to apply, and
`EXPECTED_TABLES` is **32**, not 28.

---

## 1. What has to happen, in order

| Step | Action | Reversible |
| --- | --- | --- |
| 1 | Confirm the connection target is production, deliberately | — |
| 2 | Take a verified production backup | — |
| 3 | Record the pre-migration row counts and status distribution (§2.3) | — |
| 4 | Apply migrations `0001`–`0003` per the GP-04 plan, if not already applied | No (additive) |
| 5 | Apply migration `0004-lead-management` | No (additive) |
| 6 | Verify the schema: 32 tables, 4 new tables, 23 new columns (§4.1) | — |
| 7 | Verify the backfill: every inquiry has a stage, an attribution row and a received event (§4.2) | Values recorded in step 3 |
| 8 | Confirm no customer field, ref code, attachment or note changed (§4.3) | — |
| 9 | Deploy the application build | Yes, by redeploying the previous build |
| 10 | Post-deploy checks (§6) | — |
| 11 | Hand the CRM to the owner with the user guide | — |

All four migrations are applied by one `npm run db:migrate`; they are listed separately
because each should be confirmed before the next matters.

**The migration and the deploy are separate on purpose, but less separable than in GP-04.**
0004 is additive and the old code ignores the new tables, so the schema can go first safely.
What the old code *cannot* do is write `stage` — so between step 5 and step 9, any inquiry the
public form receives will be stored with `stage = 'new'` by the column default while the old
code writes only `status`. That is consistent, not broken: `new` projects to `pending`, which
is what the old code would have written anyway. Keep the gap short regardless.

---

## 2. Before anything is applied

**2.1 Confirm the target.** Print the host, port and database name of the connection the
migration will use and read them back against the Aiven console. The migration runner prints
its target before acting. Do not proceed on an assumption about which database an environment
file points at.

**2.2 Take a verified backup.**

```
npm run db:backup          # against the production connection, read-only
npm run db:verify-restore  # against the dump file, which is all it reads
```

The verifier creates its own throwaway PostgreSQL cluster with `initdb`, restores into it,
inspects it and deletes it. It never connects to the source database, so running it cannot
affect production.

> **`EXPECTED_TABLES` in `scripts/db-verify-restore.mjs` was raised from 28 to 32 by GP-05.**
> That is correct **after** 0004 is applied. Running the verifier against a **pre-0004** dump
> will therefore report `expected 32, found 28` — which is the script working, not failing.
> Read the line rather than overriding it, and expect it on the pre-migration pass.

**An unverified backup is not a rollback plan.** If the verify pass cannot be run, stop and
resolve that first.

**2.3 Record the pre-migration state.** These are the numbers to compare against afterwards.
Keep the output **outside the repository**.

```sql
SELECT count(*) FROM inquiries;
SELECT status, count(*) FROM inquiries GROUP BY status ORDER BY status;
SELECT count(*) FROM inquiries WHERE length(btrim(admin_note)) > 0;
SELECT count(*) FROM inquiry_files;
SELECT count(*) FROM admins;
SELECT count(*) FROM services; -- and testimonials, faqs
```

**2.4 Check TLS.** The production connection uses a verified TLS connection with a CA
certificate. The migration runner uses the same `pg-config` as the application, so it inherits
that configuration; it does not relax it. Confirm `DATABASE_SSL` and the CA variable are
present in the environment the migration runs in. **No TLS setting is weakened for this
migration.**

---

## 3. Applying the migration

```
npm run db:migrate
```

Expected output: `0004 lead-management` applied (plus 0001–0003 if they had not been), then
`Database is up to date.`

The runner applies each file in a single transaction. If 0004 fails, nothing from it is left
behind.

### What 0004 will do to production data

**Schema (no data change):** 23 new columns on `inquiries`, all with defaults or nullable; 9
new `CHECK` constraints; 6 new indexes; 4 new tables. Full detail in
`GP-05-CRM-DATA-MODEL.md`.

**Data, three backfill statements:**

1. **`inquiries.stage` is set from `status`**, for rows the CRM has never touched
   (`stage_changed_at IS NULL AND stage = 'new'`):

   | `status` | → `stage` |
   | --- | --- |
   | `pending` | `new` |
   | `in_review` | `qualifying` |
   | `completed` | `closed_unspecified` |

   `closed_unspecified` means "the owner had finished with it; the old schema could not say
   whether it was won or lost". It does **not** claim either outcome, is not selectable in the
   UI, and asks the owner to set the real outcome when they know it.

   `converted_at`, `qualified_at`, `first_contacted_at` are left `NULL` for these rows. Those
   dates were never recorded and are not guessable, and an invented conversion date would
   corrupt every conversion metric built on it.

2. **One `lead_attribution` row per existing inquiry, with `provenance = 'unknown'`** and
   `captured_at = created_at`. Not `'direct'` — these leads arrived before the website
   captured attribution, and "we did not measure this" is a different statement from "this
   visitor came directly".

3. **One `inquiry_received` activity per inquiry**, dated `created_at`, deduplicated by
   `dedupe_key`. Plus, for any inquiry with a non-empty `admin_note`, **a copy** of that note
   as a `note_added` activity. The original `admin_note` column is left in place — a copy is
   additive, a move is not.

### What it will not do

It drops nothing, renames nothing, truncates nothing, reseeds nothing, and changes no
customer field, ref code, attachment, admin record or CMS record. It does not touch
`inquiry_files`, `admins`, `settings`, `services`, `products`, `projects`, `case_studies`,
`testimonials`, `faqs`, `media_assets` or `process_steps` at all. It reads no R2 object.

---

## 4. Verification immediately after step 5

### 4.1 Schema

```sql
SELECT count(*) FROM information_schema.tables
 WHERE table_schema = 'public' AND table_type = 'BASE TABLE';          -- expect 32

SELECT table_name FROM information_schema.tables
 WHERE table_schema = 'public'
   AND table_name IN ('lead_activities','lead_tasks','lead_attribution','lead_notifications');
                                                                       -- expect 4 rows

SELECT count(*) FROM information_schema.columns
 WHERE table_schema = 'public' AND table_name = 'inquiries'
   AND column_name IN ('stage','stage_changed_at','priority','assigned_to','assigned_at',
       'first_contacted_at','qualified_at','converted_at','closed_at','closed_reason',
       'next_follow_up_at','qualification','qualification_note','score','score_source',
       'score_override_note','qualified_by','intent','interest_type','interest_id',
       'interest_title','source','source_detail');                     -- expect 23

SELECT is_nullable FROM information_schema.columns
 WHERE table_name = 'inquiries' AND column_name = 'score';             -- expect YES
```

### 4.2 Backfill

```sql
SELECT count(*) FROM inquiries WHERE stage IS NULL OR stage = '';      -- expect 0
SELECT status, stage, count(*) FROM inquiries GROUP BY 1,2 ORDER BY 1,2;
-- every row must match the §3 mapping table

SELECT count(*) FROM inquiries i
  LEFT JOIN lead_attribution a ON a.inquiry_id = i.id
 WHERE a.inquiry_id IS NULL;                                           -- expect 0

SELECT provenance, count(*) FROM lead_attribution GROUP BY 1;
-- expect all 'unknown' on a fresh migration

SELECT count(*) FROM inquiries i
 WHERE NOT EXISTS (SELECT 1 FROM lead_activities a
                    WHERE a.inquiry_id = i.id AND a.type = 'inquiry_received');  -- expect 0

SELECT count(*) FROM lead_activities WHERE type = 'note_added';
-- expect the §2.3 count of inquiries with a non-empty admin_note
```

### 4.3 Nothing existing changed

```sql
SELECT count(*) FROM inquiries;        -- must equal §2.3
SELECT count(*) FROM inquiry_files;    -- must equal §2.3
SELECT count(*) FROM admins;           -- must equal §2.3
SELECT count(*) FROM inquiries WHERE length(btrim(admin_note)) > 0;  -- must equal §2.3
SELECT count(*) FROM services;         -- and testimonials, faqs — must equal §2.3
```

If any of these differ, **do not deploy**; restore the §2.2 backup into a fresh database,
compare, and investigate.

---

## 5. Deploying the build

The build configuration is unchanged and still Hostinger-compatible: `next build --webpack`,
verified in this work.

**No new runtime dependency.** GP-05 adds no package. `sharp` remains the only GP-04A install
requirement; GP-05's requirements are exactly GP-04A's.

### Environment variables

GP-05 introduces **no new environment variable**. The ones that matter to the CRM were all
introduced earlier:

| Variable | Needed for | If absent |
| --- | --- | --- |
| `SMTP_*` | Owner notification and customer acknowledgement | The lead is still saved; notifications record `not_configured` and the panel says so |
| `INQUIRY_NOTIFY_TO` (or equivalent recipient) | Who the owner notification goes to | Notifications record `no_recipient` |
| `SITE_URL` | Canonical URLs and links in email | As GP-04 |

**SMTP remains a release blocker** — see §8.

### Routes that change behaviour

| Route | Change |
| --- | --- |
| `/admin/inquiries` | Permanent redirect to `/admin/leads`, translating `status` → `stage` and carrying `q` and `page` |
| `/admin/inquiries/[id]` | Permanent redirect to `/admin/leads/[id]` |
| `/admin/leads`, `/admin/leads/[id]`, `/admin/leads/pipeline`, `/admin/leads/qualification`, `/admin/leads/follow-ups` | New |
| `/admin/marketing/attribution`, `/admin/marketing/campaigns` | New |
| `/api/inquiries` | Same endpoint, extended: accepts intent, interest and campaign fields; all existing behaviour (validation, rate limit, honeypot, ref code, save-independent-of-email) unchanged |

The redirects are `permanentRedirect` (308). Any bookmark or old email link the owner holds
still lands on the right lead.

---

## 6. After deploying

Check these in order.

1. `/` and `/en` return 200 and the public pages look exactly as before. **GP-05 changed no
   public visual design.**
2. A test submission from `/en?utm_source=test&utm_medium=verify&utm_campaign=golive#inquiry`
   produces a lead whose attribution shows `Campaign link` and those values.
3. A test submission from a detail page CTA produces a lead with the right intent and the
   right interested record, with the title snapshotted.
4. Both emails attempt, and the lead's Notification panel reflects what actually happened.
   The lead exists **even if email failed**.
5. `/admin/inquiries` redirects to `/admin/leads`; an old `/admin/inquiries/<id>` link
   redirects to that lead.
6. `/admin/leads` lists every pre-existing inquiry, with the stages from §3.
7. A pre-existing inquiry that was `completed` shows **Closed — outcome not recorded**, with
   its explanation, and its old note appears in the history marked as recorded by hand.
8. The pipeline board, qualification queue, follow-ups and both marketing screens return 200.
9. Signed out, `/admin/leads` and `/admin/leads/follow-ups` redirect to sign-in.
10. Delete the test leads from step 2–3 and confirm their activities, tasks, attribution and
    notification rows went with them.

---

## 7. Rolling back

| If | Then |
| --- | --- |
| 0004 fails | Nothing from it was applied; investigate and retry |
| 0004 succeeded but the panel is wrong | Redeploy the previous build. The new tables are simply unread, and the old code reads `status`, which 0004 did not change |
| A stage looks wrong on an old lead | It is one of the three mappings in §3. Correct it in the panel; do not re-run the migration |
| The public site is wrong | Redeploy the previous build. 0004 changed nothing the public site reads |
| Data loss is suspected | Restore the §2.2 backup into a fresh database, compare, and only then decide |

There is no reversing migration, and one is not provided. A script that dropped the CRM
tables would, by the time anyone wanted it, mean dropping the owner's own lead history.

The practical rollback is the previous build plus the untouched `status` column. That is why
`status` was kept.

---

## 8. Approval needed, and gates still open

This plan requires explicit owner approval before any step is taken, because steps 2–8 read
from or write to the production database. **GP-05's authorisation did not include it.**

### Release gates before a campaign goes live

| Gate | Status |
| --- | --- |
| Production backup, and a restore of it proved | Procedure exists and is proved locally; **not run against production** |
| Production migration of 0001, 0002, 0003 | Not applied |
| Production migration of 0004 | Not applied |
| `sharp` confirmed working on the host | Verified by resolution only |
| `zod < 4.6.6` (high, GHSA-mrhx-c7xc-m3w5) | **Open.** Pre-existing; the fix is a major version bump. Not addressed by GP-05 |
| Production credential rotation | **Open.** Not performed; outside GP-05's authorisation |
| Trusted ingress configuration (real client IP for rate limiting) | **Open.** Rate limiting is per-process and in-memory; behind a proxy it needs a trusted-proxy configuration to key on the real client |
| Effective rate limiting across instances | **Open.** In-memory per process; a multi-instance deploy weakens it |
| SMTP configured and verified in production | **Open, and a campaign blocker.** Development tests use mocked/isolated SMTP only; no real customer was contacted. Until this is verified, lead notification cannot be relied on |
| Git checkpoint commit pushed | Not pushed. The local checkpoint commit exists; GP-05's own changes are deliberately left uncommitted for owner review |

**None of these are closed by GP-05, and none are claimed to be.**
