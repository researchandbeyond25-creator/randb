# GP-06.1 — Consent and privacy specification

**Status:** implemented locally, verified by unit tests and an eight-check runtime gate.
**Not:** a legal opinion. This document describes what the software does. It does not claim
compliance with the GDPR, the CCPA or any other statute, and nothing in it should be quoted as
if it did. A lawyer in the relevant jurisdiction has to read the behaviour described here and
say whether it is sufficient; that review has not happened.

---

## 1. The three categories

| Category | Default | Can it be refused? | What it permits |
| --- | --- | --- | --- |
| Strictly necessary | always on | no | The admin login session cookie (`rb_admin_session`, only ever set in an administrator's browser) and the consent cookie itself (`rb_consent`). |
| Analytics | **denied** | yes | A pseudonymous visitor identifier (`rb_vid`), a session identifier (`rb_sid`), first-party page and interaction events, and session-level reporting. |
| Marketing | **denied** | yes | Persisting advertising click identifiers (`gclid`, `gbraid`, `wbraid`, `fbclid`), browser advertising tags, and server-side delivery to an advertising platform. |

The consent cookie is strictly necessary for a specific reason: a refusal has to survive a
reload, and the only way to remember "no" without storing it is to ask again every page, which
is worse for the visitor than one cookie.

### What is never treated as consent

Continued browsing, scrolling, silence, closing the banner, navigating away, or any other
inferred signal. The `source` column of `consent_records` has a closed vocabulary with no
"implied" member, so there is no value a future change could write to record one. The unit
suite asserts that `implied_by_browsing`, `scroll` and `banner_dismissed` are all rejected.

Neither optional checkbox is pre-selected. The schema defaults are `FALSE`, the cookie decoder
defaults to false, and the dialog's initial state is unchecked.

---

## 2. The public interface

Rendered by `src/components/site/consent/ConsentBanner.tsx`.

* **Banner.** A `role="region"` labelled "Cookie preferences" / "কুকি পছন্দ", pinned to the
  bottom. It is **not** a modal: there is no overlay, no scroll lock, and no way for it to
  block reading the page or submitting an inquiry. There is also no dismiss-without-answering
  control, because a dismissal is not an answer and must not be recorded as one.
* **Three controls of equal weight.** "Allow everything", "Allow nothing optional" and
  "Choose what to allow" share one class (`choiceButton`). Accepting is not visually easier
  than refusing; that is a requirement, not a styling shortcut, and the comment in the source
  says so, so a later redesign cannot quietly change it.
* **Preferences dialog.** `role="dialog" aria-modal="true"`, focus trapped, Escape closes it,
  focus returns to the control that opened it. Per-category explanation, with the strictly
  necessary category shown as "Always on" rather than as a disabled checkbox.
* **Reopening and withdrawal.** `ConsentPreferencesButton` in the footer, on every public page,
  in both languages. Unchecking both categories and saving is a withdrawal.
* **Languages and themes.** All copy comes from the i18n `consent` dictionary and the policy
  record, in Bangla and English. All colours are design tokens (`bg-surface`, `text-ink`,
  `border-line`, …), so Day and Night Mode both work.
* **Loading.** The banner asks `/api/consent` after the page renders. The public pages
  therefore stay cacheable, and — more importantly — nothing optional can run before the answer
  arrives, because there is nothing loaded to run.

---

## 3. What is recorded

`consent_records`, one live row per browser that has answered:

| Column | Why |
| --- | --- |
| `receipt_id` | An opaque random id, the visitor's receipt. Reused across changes of mind, so one browser has one history rather than several. |
| `policy_version` | FK to `consent_policies.version`. A decision is always against a version. |
| `necessary` | `CHECK (necessary)` — it cannot be recorded as refused, because it is not optional. |
| `analytics`, `marketing` | `DEFAULT FALSE`. |
| `source` | One of seven values: `banner_accept_all`, `banner_reject_all`, `preferences_save`, `withdrawal`, `policy_version_change`, `admin_record`, `api`. No implied variant exists. |
| `locale` | Which language the visitor was asked in. |
| `decided_at`, `updated_at`, `superseded_at`, `replaces_id` | The history. A change supersedes rather than overwrites. |

**No personal information is collected for a consent record.** No name, no email, no IP
address, no user agent. The receipt is random and is not derived from anything about the
visitor.

**No identifier is created to remember a refusal.** The refusal lives in the signed consent
cookie. `rb_vid` is created only when analytics is permitted.

---

## 4. The permission engine

Three modules, used by everything that could collect anything:

* `src/lib/consent/state.ts` — the cookie format and the decision logic. The cookie is
  `base64url(payload).HMAC-SHA256(payload)` using `SESSION_SECRET`, the same construction as the
  admin session. `allows(state, category)` returns true for `strictly_necessary` always, and for
  an optional category only when `status === 'resolved'` and that category is true.
* `src/lib/consent/store.ts` — the policy, the settings and the records.
* `src/lib/consent/server.ts` — `requestConsent()`, `analyticsAllowed()`, `marketingAllowed()`,
  recomputed at the moment of use.

**Server-side enforcement is the real enforcement.** `/api/analytics` reads the signed cookie
itself and answers `204` with no body when analytics is not permitted; a request body cannot
grant permission. `resolveVisit()` returns `null` — creating no visitor and no session — unless
the server-side state is resolved and analytics is allowed. `deliver()` rechecks consent
immediately before a send, so a withdrawal between queueing and sending suppresses the send.

### States the engine has to survive

| Situation | Behaviour |
| --- | --- |
| First load | `unresolved`. Nothing optional runs. |
| Hydration | The tracker starts only on the `rb:consent` event, never on mount. |
| Navigation | The cookie is read per request; the decision persists. |
| Language switch | Same cookie, same decision; only the wording changes. |
| Policy version change | `stale`. Optional permissions are withheld and the banner reappears with "we are asking again". |
| Expiry (`consent_lifetime_days`, default 180) | `stale`, same treatment. |
| Concurrent tabs | Each tab re-reads on window focus, so a decision made in one is reflected in the other. |
| Database unavailable | `currentPolicy()` returns the sentinel `unavailable` version, which makes every decision stale — the fail-safe direction. |

---

## 5. Withdrawal

1. The decision is recorded, superseding the previous one, with `source = 'withdrawal'`.
2. First-party identifiers are removed **on both sides**: `purgeVisitorsForReceipt()` deletes the
   visitor rows (and, by cascade, their sessions and events), and the response deletes the
   `rb_vid` and `rb_sid` cookies.
3. The browser tracker stops and discards its queue.
4. The advertising runtime stops dispatching, calls `fbq('consent','revoke')` and sets every
   optional Google Consent Mode signal back to `denied`. **A script already fetched cannot be
   unloaded from a live document**; what stops is everything it would be told. The next page load
   does not fetch it at all, because `/api/marketing/tags` returns an empty list. Both halves of
   that are stated rather than glossed, and the end-to-end spec asserts both.
5. Server-side delivery is suppressed: consent is re-read between retry attempts, and for an
   administrator's later lifecycle action the permission consulted is the visitor's stored
   receipt — a withdrawn or purged receipt yields no delivery.
6. A reload cannot resurrect anything: there is no identifier left and the server state denies.

> The cookie deletion in step 2 was added because the consent gate caught its absence. The
> database purge alone passed every server-side check while the browser still carried an
> analytics identifier on the next request.

**Withdrawal is not deletion.** They are different requests and this system treats them
differently:

| | Consent withdrawal | Data deletion request |
| --- | --- | --- |
| What it stops | All future optional collection, immediately. | Nothing by itself. |
| What it removes | First-party visitor, session and event records tied to the receipt, plus the two identity cookies. | Whatever the request covers, by hand. |
| What it does **not** remove | The consent records themselves (they are the evidence the decision was made), the lead record if an inquiry was submitted, and anything a third party may hold. | — |
| Third-party history | **Not** automatically erased. No such promise is made anywhere in the public copy. A platform's own deletion process would have to be used. | — |

---

## 6. Administration

`/admin/marketing/consent`. An administrator can change the wording (both languages), the
policy destinations, how long a decision stands, and the retention bounds. An administrator
**cannot**:

* turn the consent requirement off — there is no control and no column behind one;
* pre-select a category for visitors;
* inject a script, a tag or any HTML — no field on that page is rendered as markup;
* see an acceptance rate, because computing one would require counting visitors who refused.

The integration-to-category mapping is displayed, not edited: it is read from the same
`marketing_integrations` rows the enforcement reads, so it cannot drift from the truth.

Publishing a new version copies the current wording, flips `is_current`, and makes every
existing decision stale so visitors are asked again.

### Bounds

| Setting | Default | Allowed range |
| --- | --- | --- |
| `consent_lifetime_days` | 180 | 30 – 730 |
| `record_retention_days` | 730 | 90 – 2555 |
| `visitor_retention_days` | 400 | 7 – 800 |
| `session_retention_days` | 180 | 7 – 800 |
| `event_retention_days` | 180 | 7 – 800 |
| `delivery_retention_days` | 90 | 7 – 400 |
| `session_timeout_minutes` | 30 | 5 – 240 |

The bounds are enforced twice: by a `CHECK` constraint in migration 0005, and by the server
action, so a bad value is a sentence to the administrator rather than a database error.

---

## 7. The acceptance gate

`tests/e2e/gp06-consent-gate.spec.ts`, eight checks, run inside a disposable namespace with
`npm run test:e2e:isolated -- gp06-consent-gate.spec.ts`. Each check observes cookies and
network requests rather than trusting the page's own account of itself.

| # | Check | Result |
| --- | --- | --- |
| 1 | Nothing optional runs before a decision exists | pass |
| 2 | Refusing everything leaves no identifier and sends no event, across a navigation | pass |
| 3 | Allowing analytics does not allow marketing | pass |
| 4 | Allowing marketing does not quietly allow analytics | pass |
| 5 | Withdrawing stops collection, removes the identifiers, and survives a reload | pass (after the cookie-deletion fix) |
| 6 | An inquiry can be submitted with nothing optional allowed | pass |
| 7 | A decision survives navigation and a reload | pass |
| 8 | No third-party request is made while permission is denied | pass |

---

## 8. Public disclosures

* `/privacy`, `/en/privacy` — the "Cookies and tracking" section describes the actual
  behaviour: what is strictly necessary and why, that measurement and advertising start
  switched off, that no advertising platform connection is switched on, and that the lead-level
  campaign fields need no cookie.
* `/cookies`, `/en/cookies` — nine sections: the three categories, every cookie by name
  (`rb_admin_session`, `rb_consent`, `rb_vid`, `rb_sid`), what is never collected, the fact
  that marketing is not connected, how to change your mind, the withdrawal-versus-deletion
  distinction, and the retention figures.

Both end with a note that they are a description of the software, not legal advice, and claim
no statutory compliance.
