# GP-05 — CRM Data Model

**Batch:** GP-05 — Lead Capture, CRM, Qualification & Campaign Attribution
**Migration:** `db/migrations/0004-lead-management.sql`
**Status:** applied to the local development database only. Not applied to production.

---

## 1. The decision this model rests on

An inquiry and a lead are the same record.

Migration 0004 extends `inquiries` rather than creating a `leads` table beside it. The
alternative — a second table fed by the public form — was considered and rejected for three
reasons:

1. **Two pipelines drift.** The brief forbids maintaining competing Inquiry and Lead
   pipelines. If a lead were a separate row, every list, every count and every email would
   have to decide which of the two was authoritative, and sooner or later two screens would
   answer differently.
2. **The ref code, the attachments and the customer's own words already live on
   `inquiries`.** Splitting them would mean a join on every public submission and an
   orphan risk on every delete.
3. **GP-01 to GP-04A already protect that row.** Rate limiting, the honeypot, validation,
   private attachment access, individual-delete cleanup — all of it is built around
   `inquiries.id`. A new table would inherit none of it.

So: **a lead is an inquiry with a stage.** Everything GP-05 adds is additive.

---

## 2. What migration 0004 changes

Nothing is dropped, renamed, truncated or reseeded. The migration consists of:

| Change | Count | Reversible |
| --- | --- | --- |
| New columns on `inquiries` | 23 | Yes (drop column) |
| New `CHECK` constraints on `inquiries` | 9 | Yes |
| New indexes on `inquiries` | 6 | Yes |
| New tables | 4 | Yes (drop table) |
| Backfill `UPDATE` on `inquiries.stage` | 1 statement | Values recorded in §6 |
| Backfill `INSERT` into `lead_attribution` | 1 row per existing inquiry | Yes |
| Backfill `INSERT` into `lead_activities` | 1–2 rows per existing inquiry | Yes |

Every statement is written `IF NOT EXISTS` / `DROP CONSTRAINT IF EXISTS` first, so the file
is safe to re-run. Re-running it was verified to change nothing (§8).

---

## 3. New columns on `inquiries`

### 3.1 Lifecycle

| Column | Type | Default | Meaning |
| --- | --- | --- | --- |
| `stage` | `TEXT NOT NULL` | `'new'` | The lead's position in the lifecycle. One of eleven values; see `inquiries_stage_valid`. |
| `stage_changed_at` | `TIMESTAMPTZ` | `NULL` | When the stage last changed. `NULL` means the CRM has never touched this lead — which is what guards the backfill against a re-run. |
| `first_contacted_at` | `TIMESTAMPTZ` | `NULL` | First time the lead left `new`. Written with `COALESCE`, so it is the *first* contact, never the latest. |
| `qualified_at` | `TIMESTAMPTZ` | `NULL` | First time the lead reached Qualified or beyond. Also `COALESCE`-guarded. |
| `converted_at` | `TIMESTAMPTZ` | `NULL` | When the lead was marked Converted. |
| `closed_at` | `TIMESTAMPTZ` | `NULL` | When the lead entered a won or lost stage. Cleared if the lead is reopened. |
| `closed_reason` | `TEXT NOT NULL` | `''` | Why it was put on hold, lost or disqualified. Required for those three stages. |

### 3.2 Ownership and priority

| Column | Type | Meaning |
| --- | --- | --- |
| `assigned_to` | `INTEGER REFERENCES admins(id) ON DELETE SET NULL` | The administrator responsible. `NULL` = nobody. Deleting an admin un-assigns their leads rather than deleting the leads. |
| `assigned_at` | `TIMESTAMPTZ` | When ownership last changed. |
| `priority` | `TEXT NOT NULL DEFAULT 'normal'` | `low` / `normal` / `high` / `urgent`. Set by a person; the score never overwrites it. |

> **Assignment is not an access control.** Every signed-in administrator can still read and
> edit every lead. `assigned_to` records responsibility only. See
> `GP-05-LEAD-LIFECYCLE-AND-QUALIFICATION.md` §6 for the RBAC handoff to GP-17.

### 3.3 Qualification

| Column | Type | Meaning |
| --- | --- | --- |
| `qualification` | `JSONB NOT NULL DEFAULT '{}'` | The seven answers, keyed by criterion. Constrained to a JSON object. Unknown keys and unknown values are stripped by `cleanAnswers()` before storage. |
| `qualification_note` | `TEXT NOT NULL DEFAULT ''` | The eighth support area: the owner's own internal note. Not scored. |
| `score` | `SMALLINT` | 0–100, **or `NULL` for "not assessed"**. Nullable on purpose: a score of 0 is a real assessment; no score is not. |
| `score_source` | `TEXT` | `'model'`, `'override'` or `NULL`. |
| `score_override_note` | `TEXT NOT NULL DEFAULT ''` | Why a person overrode the model. A `CHECK` makes it mandatory when `score_source = 'override'`. |
| `qualified_by` | `INTEGER REFERENCES admins(id) ON DELETE SET NULL` | Who last assessed it. |

The answers are one JSONB object rather than seven columns because they are always read and
written together, always for one lead, and never queried individually. Seven nullable
columns would buy nothing and cost a migration every time the model changes.

### 3.4 What the lead is about

| Column | Type | Meaning |
| --- | --- | --- |
| `intent` | `TEXT NOT NULL DEFAULT 'consultation'` | One of eight conversion intents. |
| `interest_type` | `TEXT` | `service` / `product` / `project` / `case_study`, or `NULL`. |
| `interest_id` | `INTEGER` | The record's id. A `CHECK` requires type and id to be present or absent together. |
| `interest_title` | `TEXT NOT NULL DEFAULT ''` | **A snapshot of the title at capture time.** The owner may later unpublish or delete that product; the lead must still say what it was about. |

### 3.5 Source

| Column | Type | Meaning |
| --- | --- | --- |
| `source` | `TEXT NOT NULL DEFAULT 'unknown'` | `campaign` / `referral` / `direct` / `manual` / `unknown`. Denormalised from `lead_attribution` because the list filters on it and the board shows it. |
| `source_detail` | `TEXT NOT NULL DEFAULT ''` | A short human string, e.g. `facebook / cpc`. Never invented — empty when nothing was captured. |

### 3.6 Follow-up

| Column | Type | Meaning |
| --- | --- | --- |
| `next_follow_up_at` | `TIMESTAMPTZ` | The earliest pending task's due time, maintained by the application. Promotes the next task on completion and clears when nothing is pending. |

### 3.7 Columns deliberately left alone

`status`, `admin_note`, `ip_address`, `ref_code`, `service_title`, and every customer field
are unchanged. `status` is now a *projection* — see §5. `ip_address` remains rate-limiting
data only and is never used as a customer identity.

---

## 4. New tables

### 4.1 `lead_activities` — the history

```
id, inquiry_id → inquiries(id) ON DELETE CASCADE,
type, actor_admin_id → admins(id) ON DELETE SET NULL, actor_label,
is_system, note, detail JSONB, dedupe_key, occurred_at, created_at
```

* **Append-only by convention.** The application inserts and never updates or deletes a row
  here. The timeline is therefore what happened, not what someone later decided it should
  say.
* **`is_system`** separates a server-recorded event (a stage change) from something a person
  typed (a note, "I phoned them"). The lead workspace renders the latter with
  "· recorded by hand", because a manual contact record is not evidence a message was sent.
* **`detail`** holds small structured facts — from/to stage, a task title, a delivery
  status. It must never hold a credential, a full email body, or personal data that is not
  already on the lead.
* **`dedupe_key`** is set only for events that must occur at most once per lead
  (`inquiry_received`, the 0004 backfills). It is `NULL` for everything that may legitimately
  repeat, and the unique index ignores `NULL`s — so it constrains only what it should.

Eighteen event types are allowed by `lead_activities_type_valid`: `inquiry_received`,
`assigned`, `unassigned`, `stage_changed`, `priority_changed`, `qualification_updated`,
`note_added`, `task_created`, `task_rescheduled`, `task_completed`, `task_cancelled`,
`contact_attempt`, `customer_response`, `quotation_discussed`, `converted`, `closed`,
`reopened`, `notification`.

### 4.2 `lead_tasks` — follow-ups

```
id, inquiry_id → inquiries(id) ON DELETE CASCADE,
title, due_at, channel, priority, note, status,
assigned_to → admins(id), created_by → admins(id),
completed_at, outcome, created_at, updated_at
```

`lead_tasks_completion_consistent` enforces `(status = 'completed') = (completed_at IS NOT NULL)`.
That single constraint is what keeps "completed today" honest: a task cannot be marked done
without a time, and cannot carry a completion time while pending.

Channels: `phone`, `whatsapp`, `email`, `telegram`, `meeting`, `other`.

### 4.3 `lead_attribution` — one row per lead at most

```
inquiry_id PRIMARY KEY → inquiries(id) ON DELETE CASCADE,
utm_source, utm_medium, utm_campaign, utm_content, utm_term,
referrer_host, landing_path, submit_path, provenance, captured_at
```

A separate table because attribution is written once at capture and then only read, which
keeps the row the CRM edits all day narrow. The primary key on `inquiry_id` makes
one-row-per-lead a database fact, not an application convention.

Length caps are enforced at the storage layer *as well as* in validation, because these
eight values are the most obviously attacker-controlled input in the system: 150 characters
per UTM field, 253 for a host, 300 for a path. The full rationale is in
`GP-05-CAMPAIGN-ATTRIBUTION-SPEC.md`.

### 4.4 `lead_notifications` — delivery records

```
id, inquiry_id → inquiries(id) ON DELETE CASCADE,
type, channel, status, failure_category, attempts, attempted_at
```

Deliberately minimal: the recipient *class* (`admin_notification` /
`customer_acknowledgement`), not the address; no subject; no body. A unique index on
`(inquiry_id, type)` means a retry increments `attempts` rather than writing a second row.

Status values are `sent`, `failed`, `not_configured`, `no_recipient`.

> **`sent` means the SMTP server accepted the message.** It does not mean it reached an
> inbox, and nothing in this system can know that. Every screen that shows this value says
> so.

---

## 5. `status` is now a projection

`inquiries.status` (`pending` / `in_review` / `completed`) is kept, and is written **only**
by `legacyStatusFor(stage)` in `src/lib/crm/lifecycle.ts`, in the same SQL statement that
writes the stage:

| Stage | Projected `status` |
| --- | --- |
| `new` | `pending` |
| `contacted`, `qualifying`, `qualified`, `proposal`, `negotiation`, `on_hold` | `in_review` |
| `converted`, `lost`, `disqualified`, `closed_unspecified` | `completed` |

It is kept rather than dropped because it is the only record of what the owner had marked
before GP-05, because the dashboard badge and the pre-GP-05 test suite read it, and because
dropping a column to replace it with a better one is precisely the destructive migration the
brief forbids.

To make "one pipeline" true rather than aspirational, the one server action that could write
`status` independently — `updateInquiry` in `src/app/admin/actions.ts` — **was removed**. Its
replacement comment records why. With it gone there is no endpoint through which one record
can hold two disagreeing answers.

---

## 6. Legacy status → stage mapping

| Old `status` | New `stage` | Why |
| --- | --- | --- |
| `pending` | `new` | Exact. Nobody had acted on it. |
| `in_review` | `qualifying` | The stage that means "being assessed". It claims no contact and no outcome. |
| `completed` | `closed_unspecified` | The owner had finished with it. The old schema could not express won vs. lost, so this stage says exactly that and asks the owner to set the real outcome. |

`closed_unspecified` is **not selectable in the UI** — `SELECTABLE_STAGES` excludes it and
`checkTransition()` rejects it with "That stage only exists for leads received before the CRM".
It can only arrive via this migration.

For these rows, `converted_at`, `qualified_at`, `first_contacted_at` and every attribution
field are left `NULL`. Those dates were never recorded and are not guessable; a conversion
date invented here would corrupt every conversion metric built on it.

The `UPDATE` is guarded on `stage_changed_at IS NULL AND stage = 'new'`, so a re-run cannot
move a lead the owner has since progressed.

---

## 7. Indexes

| Index | Serves |
| --- | --- |
| `inquiries_stage_idx (stage, created_at DESC)` | The board, the stage filter, the stage-group chips |
| `inquiries_assigned_idx (assigned_to) WHERE assigned_to IS NOT NULL` | "Assigned to me" |
| `inquiries_unassigned_idx (created_at DESC) WHERE assigned_to IS NULL` | The unassigned queue |
| `inquiries_follow_up_idx (next_follow_up_at) WHERE NOT NULL` | Follow-up views |
| `inquiries_source_idx (source)` | Attribution report, source filter |
| `inquiries_interest_idx (interest_type, interest_id) WHERE NOT NULL` | Interest demand report |
| `lead_activities_lead_idx (inquiry_id, occurred_at DESC, id DESC)` | The timeline |
| `lead_activities_once_idx (inquiry_id, type, dedupe_key) UNIQUE WHERE dedupe_key IS NOT NULL` | Duplicate-event protection |
| `lead_tasks_due_idx (status, due_at)` | Overdue / today |
| `lead_tasks_lead_idx (inquiry_id, due_at)` | A lead's follow-ups |
| `lead_tasks_assigned_idx (assigned_to, status, due_at)` | "My follow-ups" |
| `lead_attribution_campaign_idx (utm_campaign) WHERE <> ''` | Campaign performance |
| `lead_attribution_source_idx (utm_source, utm_medium)` | Source mix |
| `lead_notifications_once_idx (inquiry_id, type) UNIQUE` | Duplicate-notification protection |

---

## 8. Verification

Verified with a throwaway Postgres **schema** (`zz_gp05_verify_<random>`) reached via
`?options=-c search_path=<schema>` on the connection URL, into which the baseline and all
four migrations were applied, and which was dropped with `CASCADE` afterwards. A separate
database was not used because the project's database role has no `CREATEDB` right.

26 of 26 checks passed:

* baseline plus migrations 0001–0004 apply cleanly to an empty namespace;
* all four GP-05 tables exist; `inquiries` carries 13 of 13 new CRM columns; `score` is
  nullable;
* 8 cascading foreign keys present;
* a new lead defaults to New with no score;
* moving off New stamps `first_contacted_at` and derives `status = 'in_review'`;
* a second pass through the same stage keeps the original milestone date;
* the database refuses an unknown stage, an unknown activity type and an unknown provenance;
* the legacy status constraint still holds;
* a deduplicated event is written at most once while an ordinary one is not;
* a hand-written note is not `is_system`;
* `next_follow_up_at` tracks the earliest pending task, promotes the next on completion, and
  clears when nothing is pending;
* a task cannot be completed without a completion time;
* attribution is one row per lead, last write wins;
* a 150-character campaign is accepted and a 400-character one refused **at the database**;
* a retried notification increments `attempts` instead of duplicating;
* deleting a lead removes its whole CRM footprint (4 activities, 3 tasks, 2 notifications → 0);
* re-running the migrations changes nothing;
* **the real local data was untouched — `public.inquiries` 2 → 2, 0 synthetic rows left behind.**

---

## 9. Deletion and retention

* **Deleting a lead deletes its CRM footprint.** All four new tables cascade on
  `inquiry_id`. This is deliberate: an activity, a task, an attribution row and a
  notification record are all *about* one lead and have no meaning without it.
* **Deleting an administrator does not delete leads.** `assigned_to`, `qualified_by`,
  `actor_admin_id`, `lead_tasks.assigned_to` and `lead_tasks.created_by` all use
  `ON DELETE SET NULL`. `lead_activities.actor_label` keeps the name as text so the history
  still reads sensibly after the account is gone.
* **No bulk deletion and no export were added.** GP-04's authorized individual delete
  (`deleteInquiry`) remains the only deletion path, and its attachment cleanup is unchanged.
  `src/app/admin/crm-actions.ts` ends with a comment recording this as a deliberate absence.
* **The approved retention policy is unchanged.** GP-05 adds no new retention rule and
  relaxes none.

---

## 10. Table count

The database held 28 tables and 2 views before GP-05. Migration 0004 adds four tables:
`lead_activities`, `lead_tasks`, `lead_attribution`, `lead_notifications`.

**New expected total: 32 tables, 2 views.** `EXPECTED_TABLES` in
`scripts/db-verify-restore.mjs` must be raised from 28 to 32 before the GP-05 schema is
considered verified in any environment. See `GP-05-PRODUCTION-MIGRATION-PLAN.md` §4.
