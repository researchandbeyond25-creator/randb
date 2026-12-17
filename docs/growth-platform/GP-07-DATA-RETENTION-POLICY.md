# GP-07 — Data retention policy

**Batch:** GP-07, Campaign Ready Release v1.0, Batch 7.
**Date:** 2026-12-17. **Local development only.**

---

## 1. There is no scheduler

Nothing in this release wakes up on a timer. Retention is a **command an owner runs**:

```
npm run retention:review                      # dry run, the default
node --env-file=.env scripts/retention.mjs --apply --policy=<key>
```

The dry run is the default because a cleanup that deletes on its first invocation is a
cleanup nobody reviewed. `last_run_at` and `last_run_rows` are written **only** on a real
run, so "never run" on the screen means never run.

No screen in this panel says that scheduled cleanup is active, because none is. If a
scheduler is added later — a cron entry on the host, most likely — this document and the
operations report are where that must be recorded, with evidence that it actually fires.

---

## 2. The policies

`retention_policies` (migration 0011), eight rows, **all disabled by default**:

| Key | Keep | Owner of the deletion |
| --- | --- | --- |
| `admin_audit_log` | 730 days | this script |
| `lead_communications` | 1095 days | this script |
| `rate_limit_buckets` | 1 day | this script |
| `analytics_events` | — | `scripts/analytics-cleanup.mjs` (GP-06) |
| `consent_records` | — | `scripts/analytics-cleanup.mjs` |
| `marketing_deliveries` | — | `scripts/analytics-cleanup.mjs` |
| `visitor_identifiers` | — | `scripts/analytics-cleanup.mjs` |
| `unconverted_inquiries` | — | the CRM, deliberately, one record at a time |

Four of the eight are listed here and handled elsewhere on purpose: GP-06 already owns the
analytics and consent lifecycle, and a second deletion path for the same rows would be a
second thing to keep in step. This register exists so an owner can see every retention rule
in one place, including the ones this script does not execute.

`unconverted_inquiries` has no automatic rule at all. A customer enquiry is a business
record; deleting one is a decision about a person, taken one record at a time by somebody
with `leads.delete`, and recorded in the audit log.

---

## 3. What a run does

* **Bounded.** At most `--limit` rows per statement, default 5000. A deletion that could lock
  a table for a minute is not a cleanup, it is an outage.
* **Dry run first.** The report shows, per policy, how many rows are past the keep window
  before anything is removed.
* **Audit deletion is explicit.** `admin_audit_log` has a trigger that refuses DELETE unless
  `current_setting('rb.retention', true) = 'on'`. This script sets it **inside the
  transaction** that deletes, which is the only place in the system that sets it. An
  accidental `DELETE FROM admin_audit_log` from a console fails.
* **Communications keep open work.** The `lead_communications` handler never removes a
  communication belonging to a lead that is still open, whatever its age: the correspondence
  of a live enquiry is part of the enquiry.
* **Owner data is never touched.** Administrator accounts, roles, permissions, CMS content,
  settings and the owner's own records have no retention rule and are not reachable by this
  script.

---

## 4. Current state

Dry run against the owner's database on 2026-12-17:

```
admin_audit_log        keep   730d  due 0  disabled, never run
lead_communications    keep  1095d  due 0  disabled, never run
rate_limit_buckets     keep     1d  due 0  disabled, never run
```

Nothing was due and nothing was removed. **No destructive retention cleanup has been
executed against the owner's data**, in this batch or any previous one.

---

## 5. What the privacy policy says

The public privacy policy already describes what is collected and why. GP-07 adds no new
category of personal data: the communication records hold correspondence the business itself
wrote, and the audit log holds administrator actions, not customer records. The policy's
disclosures were reviewed against the new tables and needed no new claim about retention
periods, because none of the new rules is active.
