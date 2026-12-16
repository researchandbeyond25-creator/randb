# GP-06 — Production activation checklist

Every item is labelled with its real state. The six labels:

| Label | Meaning |
| --- | --- |
| **LOCAL** | Implemented and working on the local development installation. |
| **MOCK** | Verified against a mock, stub or isolated transport only. No real platform was contacted. |
| **OWNER** | Requires a decision or a value from the owner. |
| **PLATFORM** | Requires a live test against the real platform before it can be trusted. |
| **DEPLOY** | Requires production deployment. |
| **REVIEW** | Requires a security or privacy review by a person. |

Nothing below has been done in production. No production database, storage bucket, advertising
account or deployment was contacted by this batch.

---

## 1. Database

| Item | State |
| --- | --- |
| Migrations 0005, 0006, 0007 written and applied to the local database | **LOCAL** |
| Applied first into a disposable namespace, then to the owner's local database | **LOCAL** |
| Repeat migration is a no-op | **LOCAL** |
| Backup taken and restore verified into a disposable cluster | **LOCAL** |
| `EXPECTED_TABLES` in the restore verifier raised to 43 | **LOCAL** |
| Apply the same three migrations to production, in order, after a verified production backup | **DEPLOY** |
| Confirm the production application role still has no additional privileges | **DEPLOY**, **REVIEW** |

See `GP-06-PRODUCTION-MIGRATION-PLAN.md` for the procedure.

---

## 2. Consent foundation

| Item | State |
| --- | --- |
| Three categories, optional ones denied by default | **LOCAL** |
| Server-side enforcement, signed cookie, no client-trusted boolean | **LOCAL** |
| Eight-check acceptance gate passing | **LOCAL** |
| Bilingual banner, dialog, footer control, withdrawal | **LOCAL** |
| Privacy and cookie disclosures published in both languages | **LOCAL** |
| Review the wording with a lawyer in the operating jurisdiction | **OWNER**, **REVIEW** |
| Decide the final retention figures (defaults: 180-day decision lifetime, 180-day events) | **OWNER** |
| Confirm the policy version date and publish the first production version | **OWNER**, **DEPLOY** |
| Verify `SESSION_SECRET` is set in production (the consent cookie is signed with it) | **DEPLOY** |
| Verify `COOKIE_SECURE` is not disabled in production | **DEPLOY** |

---

## 3. First-party visitor intelligence

| Item | State |
| --- | --- |
| Visitor and session identifiers created only after analytics consent | **LOCAL** |
| `httpOnly`, `sameSite=lax`, secure in production | **LOCAL**, secure flag **DEPLOY** |
| Event registry, allowlisted properties, server timestamps, deduplication | **LOCAL** |
| Collection endpoint: same-origin, 16 KiB cap, 20-event batch, 120/10min | **LOCAL** |
| Retention cleanup script, dry-run by default | **LOCAL** |
| Decide how the cleanup script is scheduled in production — **there is no worker; it is a manual or cron-invoked script** | **OWNER**, **DEPLOY** |
| Confirm the 30-minute session timeout is the figure you want to publish | **OWNER** |
| Review the public event list against what you actually want recorded | **OWNER**, **REVIEW** |

---

## 4. Advertising integrations

**All disabled. No account connected. No event transmitted.**

### Before enabling anything at all

| Item | State |
| --- | --- |
| Privacy review of sending visitor data to a third party | **REVIEW** |
| Update the cookie policy to name the platform, before it loads | **OWNER**, **REVIEW** |
| Add the platform's script origin to the CSP — origin-specific, never `unsafe-inline` | **DEPLOY**, **REVIEW** |
| Confirm no TLS, authentication or header protection is weakened to make a tag work | **REVIEW** |

### Meta Pixel

| Item | State |
| --- | --- |
| Library loading, `fbq('init')`, event dispatch with shared `eventID`, consent gating, revoke on withdrawal | **LOCAL** — functional, verified in a real browser with the vendor host intercepted |
| Pixel id | **OWNER** |
| Set `mode = 'live'` (deliberately not possible from the admin UI; a database change made during activation) | **DEPLOY** |
| Confirm in `test` mode first: every gate runs and the built request is recorded without being sent | **OWNER** |
| Verify events arrive and that no `Purchase` is ever sent | **PLATFORM** |

### Meta Conversions API

| Item | State |
| --- | --- |
| Payload construction with no `user_data`, mapping, shared event id, outcome recording | **LOCAL** |
| HTTP execution, `AbortController` timeout, bounded retry, response classification, deduplication, withdrawal suppression | **LOCAL** — functional, executed against a local HTTP server by 23 tests |
| Host allow-list (`graph.facebook.com` only) and the loopback-only test seam | **LOCAL** |
| Confirm the pinned Graph API version (`v21.0`) is still current at activation | **OWNER**, **PLATFORM** |
| Access token placed in the server environment under the named variable | **OWNER**, **DEPLOY** |
| Verify deduplication against the browser pixel | **PLATFORM** |
| Advanced matching / enhanced customer data | **deferred — not in scope, requires REVIEW** |

### GA4

| Item | State |
| --- | --- |
| `gtag/js` loading, `send_page_view: false`, event dispatch to the measurement id | **LOCAL** — functional, verified in a real browser with the vendor host intercepted |
| Measurement id | **OWNER** |
| Verify no personal data and no CRM reference code in any parameter | **PLATFORM**, **REVIEW** |

### Google Tag Manager

| Item | State |
| --- | --- |
| Container loading and the `gtm.js` start event, gated by the consent engine | **LOCAL** — **partial**: the plan is unit-tested, but with no container id there is nothing to load, so no browser verification exists |
| Container id | **OWNER** |
| **Review every tag inside the container.** This system controls whether GTM loads, not what GTM then does. | **REVIEW**, **PLATFORM** |

### Google Ads

| Item | State |
| --- | --- |
| Conversion mapping for lead created / qualified / converted, with no monetary value, dispatched in the browser through `gtag` | **LOCAL** — functional |
| Conversion id and labels | **OWNER** |
| Verify conversions register | **PLATFORM** |
| Server-side conversion upload | **deferred** — needs an OAuth service account and developer token; `resolveEndpoint` deliberately has no endpoint for it and says so |
| Offline conversion upload, enhanced conversions | **deferred — not in scope, requires REVIEW** |

### Google Consent Mode

| Item | State |
| --- | --- |
| Default-denied pushed before any Google library loads, update after the decision, signals mapped separately, no pre-consent pings | **LOCAL** — functional, the ordering asserted in a real browser |
| Verify the signals Google actually receives | **PLATFORM** |

### The environment guard

`MARKETING_LIVE_DELIVERY=enabled` **and** `NODE_ENV=production` are both required before any
real request can leave the machine. Setting the variable anywhere else changes nothing. Leave it
unset until every row above is satisfied.

---

## 5. Marketing dashboard

| Item | State |
| --- | --- |
| Ten marketing screens, all on real queries | **LOCAL** |
| Metric dictionary written | **LOCAL** |
| Unmeasured figures shown as "not connected", never fabricated | **LOCAL** |
| Decide whether advertising cost data will ever be connected, and from where | **OWNER** |

---

## 6. Explicitly not claimed

* Not claimed: GDPR, CCPA or any statutory compliance.
* Not claimed: Google or Meta platform certification or policy compliance.
* Not claimed: full WCAG conformance.
* Not claimed: field Core Web Vitals.
* Not claimed: verified Meta deduplication. The shared event id is implemented and the browser
  and server surfaces demonstrably carry the same value, but only Meta can confirm that Meta
  deduplicated on it.
* Not claimed: that any vendor has ever received a request from this installation. The transport
  and the browser runtime are exercised against a local HTTP server and intercepted browser
  requests respectively; no vendor host has been contacted.
* Not claimed: that the pinned Graph API version, request shape or error vocabulary still match
  Meta's current documentation. They were written from the published contract and have never
  been answered by Meta.
* Not claimed: production advertising readiness.
* Not resolved by this batch: the pre-existing Zod advisory, credential rotation, trusted
  ingress configuration, shared rate limiting across instances, or production SMTP.
