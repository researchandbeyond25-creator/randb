# GP-07 — Identity, roles and permissions

**Batch:** GP-07, Campaign Ready Release v1.0, Batch 7. **Module:** GP-17 (identity portion).
**Date:** 2026-12-17. **Local development only.**

This replaces the previous model, in which every signed-in administrator had full authority
over everything. It is **not** a parallel authentication system: the existing session cookie,
the existing password hashing and the existing login route are unchanged. What is new is
what an authenticated administrator is *allowed to do*.

---

## 1. The registry

`db/access-registry.json` is the single source of truth: **37 permissions** in 9 groups, five
editable role presets, three lead scopes. `npm run db:access` (`scripts/sync-access.mjs`)
synchronises it into `admin_permissions` and the preset role grants. Nothing in the
application invents a permission key; `PERMISSION_KEYS` is read from this file.

Groups: dashboard and reporting, content, media, leads, marketing, SEO, communication,
administration, settings.

Sensitive permissions — marked in the registry and shown as such in the role editor:
`leads.delete`, `leads.files`, `leads.view_all`, `marketing.integrations`, `consent.manage`,
`comms.send`, `comms.templates`, `admins.manage`, `roles.manage`, `sessions.revoke`,
`settings.edit`.

### Every permission is enforced, and the registry is checked for that

A permission that nothing checks is worse than one that is missing: it appears in the role
editor, an owner grants or withholds it believing it governs something, and it governs
nothing. The GP-07 acceptance run audited all of them against the source and found three:

| Key | What was wrong | What was done |
| --- | --- | --- |
| `content.publish` | defined, but the publish and unpublish actions guarded on `content.edit` | the publish paths now check `content.publish`, so editing and publishing are genuinely separable. No role's authority changed: the Content Manager preset holds both. |
| `sessions.revoke` | defined, but `revokeAdministratorSessions` guarded on `admins.manage` | the action now checks `sessions.revoke`. The owner holds every permission, so nobody's authority narrowed. |
| `reports.export` | described a download that does not exist anywhere | **removed from the registry** and from the Administrator preset, to return with the feature. The registry sync deleted the row and its grants: 37 → 36 permissions, 58 → 57 grants. |

`tests/security/gp07-permission-registry.test.ts` now fails if any registry key is absent
from the application source, if a preset grants a key that does not exist, or if publishing
and session revocation stop checking their own permissions.

### Deny by default

`can(identity, key)` returns false unless the identity's role grants that exact key. A
permission that does not exist is denied. A disabled account resolves to **no identity at
all** rather than to an identity with no permissions: "signed in but permitted nothing" is a
confusing state to render, and the correct behaviour for a disabled account is to be signed
out.

---

## 2. The owner

One role carries `is_owner`, enforced by the partial unique index
`admin_roles_single_owner`. An owner holds every permission without listing them, so a
permission added in a later release is not accidentally withheld from the owner.

### How the existing administrator became the owner

Migration 0008 assigned the owner role to the administrator with the **lowest id** — the
first account ever created in this installation. Not by name, not by email, not by anything
supplied in a form. An untrusted string must never be able to select who the owner is.

### What cannot happen

Enforced by database triggers (`admins_last_owner_guard`, `admin_roles_owner_guard`), not
only by application code:

* the last **active** owner cannot be demoted to another role;
* the last active owner cannot be disabled;
* the last active owner cannot be deleted;
* a second role cannot be marked as the owner role;
* the owner role's permission list cannot be edited (the editor does not offer it).

Enforced in the server actions (`src/app/admin/access-actions.ts`):

* **only an owner may grant the owner role**;
* nobody may change **their own** role — self-lockout and self-escalation are the same bug;
* an owner's password cannot be reset from the administrator screens. Changing the owner's
  password requires the owner's own session and their current password.

`tests/security/gp07-authorization.test.ts` asserts the database half of this directly
against PostgreSQL.

---

## 3. Role presets

Shipped, and **editable** — a preset is a starting point, not a fixed grant.

| Role | Permissions | Lead scope |
| --- | --- | --- |
| Owner | all 37, implicitly | all |
| Administrator | 24 | all |
| Content Manager | 9 | none (no lead permissions) |
| CRM Operator | 10 | assigned |
| Marketing Operator | 7 | none |
| Analyst | 8 | none |

The Analyst preset is the one worth naming explicitly: it carries the reporting permissions
and **no** lead-detail permission, so an analyst sees every figure and no customer.

---

## 4. Record-level access to leads

Three scopes, on the administrator's row and settable per account:

| Scope | Sees |
| --- | --- |
| `assigned` | only leads assigned to them |
| `unassigned` | their own, plus leads with no owner |
| `all` | every lead |

`leadScopeClause(identity, alias, nextParam)` returns **SQL plus parameters**, not a boolean,
because the restriction has to be applied *in the query*. Filtering after the fact means the
rows were already read, which is how a drill-down leaks a lead an operator may not see.

Applied in:

* `buildWhere` in `src/lib/crm/leads.ts` — every list, board and count;
* `canReachLead` — the lead detail page, which answers **404** (not 403) for a lead out of
  scope, so the response does not confirm the record exists;
* `requireLead` and `requireTaskLead` in `src/app/admin/crm-actions.ts` — every write;
* `/api/admin/files/[id]` — attachment download, which now checks `leads.files` **and**
  reach, and answers 404 out of scope. This closed an IDOR: before GP-07 any signed-in
  administrator could fetch any attachment by id.
* `src/lib/comms/history.ts` — the communication centre joins through the inquiry and applies
  the same clause, so an operator cannot read another operator's correspondence.

**Assignment alone grants nothing.** Being handed a lead does not add a permission; a scope
decides which records a permission applies to. Asserted directly in the authorization test.

---

## 4a. Counted figures: company-wide is a separate permission (GP-08.1)

A total is information. Until GP-08.1 every dashboard counter was counted across the whole
business for anybody holding `dashboard.view`, while every list beneath it was scoped — so an
operator who could open three leads was told how many hundred the business had, and the
counter and its own drill-down disagreed.

The corrected rule, and it is **one** rule rather than a second authorization system:

| Permission | What it decides |
| --- | --- |
| `dashboard.view` | whether the dashboard opens at all |
| `dashboard.company_metrics` | whether its figures are counted across the business, or inside this administrator's own record scope |

`aggregateScopeClause(identity, alias, nextParam)` in `src/lib/access/session.ts` returns the
fragment to count inside: `TRUE` when the viewer holds `dashboard.company_metrics` (the owner
holds every permission, so the owner always does), otherwise exactly the `leadScopeClause`
fragment that decides which leads they may open. The restriction is applied **in the query**
for the same reason as the record-level one: a COUNT filtered afterwards has already counted
everything.

**Corrected by GP-08.2-R.** This section previously said a counter and the list it links to
"cannot disagree". That was too strong, and reading it as a requirement produced a real
authorization defect — a record-bearing follow-up query was handed the aggregate scope so that
its list would match its counter. The policy is:

> An aggregate counter and a record list each use their own authorized scope. They agree when
> those scopes are identical, and they deliberately differ when company-wide figures are
> granted without company-wide record access — the counter then speaks for the business while
> the list still speaks only for the records this administrator may open.

A screen in that position says which it is showing (`Company-wide.` / `Your leads only.`, and
on the follow-ups screen `counts company-wide, list your leads only`). Making the list match
the counter is the defect, not the fix.

Applied in:

* `src/app/admin/(panel)/page.tsx` — every pipeline, work and demand figure, and the
  period comparison;
* `src/app/admin/(panel)/layout.tsx` — the three sidebar badges;
* `src/app/admin/(panel)/leads/follow-ups/page.tsx` and `src/lib/crm/tasks.ts` — the follow-up
  **counts** only. The follow-up **lists** carry a lead's reference, the customer's name and the
  lead's id, so since GP-08.2-R they take `recordScopeClause()` instead: a `RecordScope` carries
  `kind: 'record'` and no `companyWide`, so the type checker refuses an aggregate scope at a
  record-bearing query (`listTasks`). The dashboard's lead and follow-up panels additionally
  require `leads.view` and are not queried without it;
* `src/app/admin/(panel)/leads/qualification/page.tsx` — the qualification headline counts;
* `src/lib/crm/metrics.ts` — the scope is a **required argument** on every function that
  counts leads, so a new screen cannot quietly default to the whole business.

**What it is not.** It widens counted figures and nothing else: it opens no lead, no customer
detail, no attachment and no message — those remain with `leads.view`, `leads.files`,
`comms.view` and record scope. Asserted directly, over HTTP and in SQL.

**Who holds it.** No preset. It was added to the registry and granted to no non-owner role,
so nobody gained company-wide figures by this change; the owner grants it deliberately, per
role, on `/admin/access/roles`. An administrator whose record scope is already every lead
(the Administrator preset holds `leads.view_all`) is unaffected, because their scope fragment
is already `TRUE` — nothing was granted to them, their scope simply has no narrower reading.

**Where it does not apply, and why that is deliberate.** The marketing workspace
(`/admin/marketing/*`) stays company-wide under its own `marketing.view` grant, whose registry
description is already "visitors, sessions, acquisition, campaigns, funnel and attribution"
across the business. Campaign totals narrowed to one operator's assigned leads would be a
misleading marketing report rather than a safer one. The call sites say so in the code
(`COMPANY_WIDE_METRICS`) rather than defaulting to it silently.

**Screens say which they are showing.** The dashboard's own description reads either
"Company-wide." or "Your leads only.", because an unlabelled total is a total two people will
read differently.

---

## 5. Where authorization is enforced

| Surface | Mechanism |
| --- | --- |
| admin pages (62 page components, plus the bilingual preview layout) | `requirePermission('<key>')` at the top of the server component |
| server actions (7 action files) | `assertPermission('<key>')` as the first statement |
| API routes | `currentIdentity()` + `can(...)` + record-level reach |
| protected queries | `leadScopeClause` inside the SQL |
| file access | permission + reach, 404 on failure |

`requireAdmin()` — the old "any administrator" gate — has **no call sites left** outside its
own deprecated definition, which remains only because one GP-04A test mocks it.

**Sidebar visibility is not an authorization control.** The navigation hides what an
administrator cannot use, and that is a convenience. Typing the URL reaches the same
`requirePermission` call, which redirects to `/admin/not-permitted`. Every route was probed
anonymously and authenticated; all 56 navigation destinations answer 307 to a signed-out
request.

---

## 6. Sessions

Stateless HMAC cookie, `rb_admin_session`. GP-07 added **`epoch`** to the payload, alongside
the existing password-hash version. A cookie is valid only while its epoch matches
`admins.session_epoch`; a missing epoch reads as 0, so cookies issued before this release
remain valid until something revokes them.

Sessions are revoked — the epoch is incremented — when:

* the account is disabled;
* the account's password is changed or reset;
* the account's role changes;
* the account's lead scope changes;
* an owner revokes them explicitly from the administrators screen.

A role change revoking sessions is the important one: without it, an administrator who has
just been demoted keeps their old authority until their cookie expires.

---

## 7. Account lifecycle

* **Creation**: an owner (or an administrator with `admins.manage`) creates the account and
  **types the first password**. There is no generated password, no invitation email and no
  reset link, because sending either would be real outbound customer-facing mail, which this
  batch does not authorise. **No plaintext password is ever displayed or stored.**
* **Disabling** is preferred to deletion: `is_active`, `disabled_at` and `disabled_reason`
  keep the history of who did what intact. A disabled account's sessions are revoked
  immediately.
* **Reactivation** restores access without restoring the old sessions.
* Lifecycle metadata: `last_login_at`, `password_set_at`, `updated_at`.

No additional real user was created and no role was assigned to any real person during this
batch. Every non-owner account used in testing was synthetic, inside a disposable namespace,
and removed with it.

---

## 8. The audit trail

`admin_audit_log`, append-oriented and enforced as such:

* trigger `admin_audit_no_update` refuses **every** UPDATE;
* trigger `admin_audit_no_delete` refuses DELETE unless `current_setting('rb.retention',
  true) = 'on'`, which only `scripts/retention.mjs` sets, inside its own transaction.

Each entry holds: actor id, actor label (name and address, so an entry still names who acted
after the account is gone), action, resource type, resource id, outcome (`ok`, `denied`,
`failed`) and a short safe summary.

**What never goes into it**: full customer records, passwords, tokens, message bodies,
confidential attachments. An audit entry says *what happened*; the thing it happened to lives
in the table that governs access to it.

Read at `/admin/security/audit` with `audit.view`, filterable by action and outcome, 50 per
page.
