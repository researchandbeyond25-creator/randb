# GP-06.2 — First-party visitor intelligence: data model

Migration **0006-visitor-intelligence.sql**. Five new tables, plus additive columns on the
GP-05 `lead_attribution` table. Nothing in this model exists for a visitor who has not
permitted analytics.

---

## 1. What this is not

Stated first, because the absences are the design:

* **No raw IP address is ever a visitor identity.** IP is used for rate limiting only and is
  not stored on any table in this migration.
* **No fingerprinting of any kind** — not browser, not canvas, not device. No signal is
  collected to derive an identifier from; the identifier is a random UUID.
* **No cross-site identity matching.** There is nothing to match with.
* **No hidden identifier that could outlive a withdrawal.** There are exactly two identity
  cookies and both are deleted on withdrawal.
* **No session replay and no heatmap recording.** No mouse movement, no scroll trace, no DOM
  snapshot, no screen recording.
* **A pseudonymous identifier is not anonymous data.** `rb_vid` identifies a browser across
  visits; it carries no name, but it is not anonymous and this documentation does not call it
  anonymous.

---

## 2. Identifiers

| Cookie | Set when | Attributes | Lifetime |
| --- | --- | --- | --- |
| `rb_vid` | Analytics permitted, on the first eligible request | `httpOnly`, `sameSite=lax`, `secure` in production, path `/` | `visitor_retention_days`-aligned, refreshed while active |
| `rb_sid` | Same | Same | `session_timeout_minutes`, refreshed on activity |

Both are random UUIDv4, generated server-side. `httpOnly` so the page cannot read them back,
which removes the simplest route by which a third-party script could copy an identifier it was
never given.

`resolveVisit()` returns `null` — creating nothing at all — unless the server-side consent
state is `resolved`, analytics is allowed, **and** a consent receipt exists. There is no code
path that creates a visitor before that is true.

---

## 3. `visitors`

| Column | Notes |
| --- | --- |
| `visitor_id` UUID PK | Random, opaque, pseudonymous. |
| `consent_receipt_id` | The receipt the permission came from, 16–64 characters by `CHECK`. This is what makes a withdrawal able to find its own records. |
| `first_seen_at`, `last_seen_at` | |
| `session_count` | Bounded 0–100000. |
| `withdrawn_at` | Set on withdrawal. Nothing reads a withdrawn visitor and no new event may reference one; the cleanup job removes the row. |

Indexes: `last_seen_at`; partial on `withdrawn_at` where not null.

---

## 4. `visitor_sessions`

A session is a run of activity by one consented visitor with **no gap longer than
`consent_settings.session_timeout_minutes`** — default **30 minutes**, configurable in the
range 5–240. The timeout is configuration rather than a constant precisely because every
analytics product picks a different number, and a session count means nothing unless the
number is stated next to it.

Acquisition columns per session: `landing_path`, `referrer_host`, the five UTM fields,
`provenance` (`campaign | referrer | direct | manual | unknown`), `locale`, and the four
nullable paid-click identifiers. Counters: `page_view_count`, `event_count`, both bounded.

Length caps mirror GP-05's, for the same reason: these values come straight off a query string.

Six indexes, including a partial one on open sessions (`WHERE ended_at IS NULL`), which is the
lookup the collection endpoint performs on every event.

### Rules

* **No session is counted before analytics consent exists.** A visitor who refuses has no row.
* **Consent granted after arrival records only what is legitimately available at that point.**
  The acquisition context is read from the current request and from a per-tab `sessionStorage`
  entry (`rb:acq`) captured on arrival — which is the visitor's own browser, not a server
  record. No earlier page views are back-filled.
* **No unconsented browsing history is reconstructed.** Ever. There is no mechanism to.

---

## 5. `analytics_events`

| Column | Notes |
| --- | --- |
| `event_id` UUID **UNIQUE** | Supplied by the caller so a retried beacon stores once. This uniqueness is what makes lead creation and conversion idempotent rather than nearly so. |
| `name` | FK to `analytics_event_types(name)`. An unregistered name cannot be inserted — the constraint, not just the validator, refuses it. |
| `occurred_at` | **Server default `now()`.** No client-supplied time is accepted. |
| `visitor_id`, `session_id`, `inquiry_id` | All nullable. An authoritative server event has an `inquiry_id` and may have no visitor. |
| `path` | `CHECK` forbidding `?`, `#` and `//`. The query string is dropped before storage. |
| `entity_type`, `entity_id`, `cta_id` | Validated against closed vocabularies. |
| `utm_source`, `utm_medium`, `utm_campaign` | Denormalised campaign context, so a report does not join three tables per row and a later session edit cannot rewrite history. |
| `props` JSONB | Allowlisted keys only, and bounded by `length(props::text) <= 2000`. (A key-count `CHECK` is not possible: PostgreSQL forbids subqueries in `CHECK`, and `jsonb_object_keys` needs one.) |

Six indexes, covering the time, name, session, visitor, campaign and path access paths.

### What is never captured

Form field contents · customer names · email addresses · phone numbers · research requirements ·
inquiry descriptions · passwords · keystrokes · clipboard contents · attachments · arbitrary page
text · full URLs with sensitive query parameters.

Enforced by an **allowlist**, not a filter: `ALLOWED_PROPS` names the permitted keys per event
and `sanitizeProps` keeps only those, with closed vocabularies for the values. A unit test
feeds it an email address, a name, a message and a password and asserts that only `locale` and
`cta` survive.

---

## 6. `lead_visitors`

One row per lead at most (`inquiry_id` is the primary key). `basis` is
`submitted_in_session` or `admin_linked`.

* Association happens **after** the inquiry is saved and outside its transaction, so an
  analytics failure can never fail an inquiry.
* **Analytics consent is not required to create a lead.** A lead with no consented session
  simply has no row here.
* **No retroactive association of unconsented activity.** A row is written only for a session
  that existed at submission time.
* Reference codes are untouched; this table does not participate in generating them.

### The four lead populations, kept distinct

| Population | How it is identified |
| --- | --- |
| Tracked | Has a `lead_visitors` row. |
| Untracked | No row — the visitor did not permit analytics, or arrived before GP-06. |
| Campaign-attributed but unassociated | `lead_attribution.provenance = 'campaign'` with no `lead_visitors` row. Real campaign data, no session record. |
| Historical unknown | `lead_attribution.provenance = 'unknown'`. Never reported as direct traffic. |

---

## 7. Attribution columns on `lead_attribution`

Additive and nullable: first-touch and last-touch source/medium/campaign and timestamps,
`visitor_id`, `session_id`, `touch_count`.

* **First touch is never overwritten** once set.
* **Known attribution is never overwritten with empty parameters.**
* **`unknown` is never promoted to `direct`.**
* The GP-05 lead-level UTM collection is unchanged and still works without any optional
  consent — that is deliberate: it is a property of the submitting request, needs no cookie,
  and is disclosed as such on the privacy page.
* No historical data is fabricated. Leads that predate GP-06 keep `unknown` and are reported
  as unknown.

---

## 8. Retention and cleanup

`scripts/analytics-cleanup.mjs`, `npm run analytics:cleanup`. **Dry run by default**; `--apply`
is required to delete anything. It refuses to run against a non-local host or with
`DATABASE_SSL=true`.

| Rule | Bound | Default |
| --- | --- | --- |
| Withdrawn visitors | removed once `withdrawn_at` is past | immediate |
| Stale visitors | `visitor_retention_days` | 400 |
| Sessions | `session_retention_days` | 180 |
| Events | `event_retention_days` | 180 |
| Delivery records | `delivery_retention_days` | 90 |
| Superseded consent records | `record_retention_days` | 730 |

A consent record still in force is never removed. Nothing in this batch has been run with
`--apply` against the owner's database; the dry run reports zero rows past any bound.
