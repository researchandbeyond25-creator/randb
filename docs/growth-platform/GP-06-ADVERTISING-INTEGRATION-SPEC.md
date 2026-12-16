# GP-06.3 — Advertising and analytics integration specification

**Every integration is disabled by default and no live connection exists.** No Meta or Google
account is connected and no real event has ever been transmitted.

Both runtime paths are implemented and locally verified. The server-side transport executes
real HTTP — the automated tests drive it against a local server on 127.0.0.1 and assert on what
arrived — and the browser runtime really loads vendor libraries and calls their functions, with
every vendor host intercepted by a local stub in the end-to-end spec. What stands between those
paths and a vendor is the containment described in §5, not an unwritten function.

This document distinguishes, for each destination: **functional and locally verified**,
**mock-verified**, **disabled pending authorized live activation**, and **explicitly deferred**.

---

## 1. Status by destination

| Destination | Implementation | Locally verified by | Live activation still requires |
| --- | --- | --- | --- |
| Meta Pixel (browser) | **Functional** — library loaded by `TagRuntime`, `fbq('init')`, event dispatch with a shared `eventID`, consent-gated, revoked on withdrawal | `gp06-tag-runtime.spec.ts` checks 1–6 with `connect.facebook.net` intercepted; `gp06-browser-runtime.test.ts` | A pixel id, a privacy review, production deployment, a real platform test |
| Meta Conversions API (server) | **Functional** — endpoint resolution, real `fetch` with an AbortController timeout, bounded retry, response classification, deduplication, withdrawal suppression | `gp06-delivery.test.ts` — 23 tests driving the real transport against a local HTTP server | An access token in the server environment, production plus `MARKETING_LIVE_DELIVERY=enabled`, a platform test, authorization |
| GA4 | **Functional** — `gtag/js` loaded, configured with `send_page_view: false`, events dispatched to the measurement id | `gp06-tag-runtime.spec.ts` checks 3–4, 6 | A measurement id, production deployment |
| Google Tag Manager | **Partial** — the container is loaded and the `gtm.js` start event pushed, under the same consent gate. What the container then loads is the container's own business and cannot be policed from the page | Unit-tested plan only; no container id exists to load | A container id **and a review of every tag inside it**, because GTM can bypass this engine |
| Google Ads conversions | **Functional (browser)** — conversion events dispatched through `gtag` for lead created / qualified / converted. Server-side conversion upload is **deferred** | `gp06-browser-runtime.test.ts`; shares the GA4 loader | A conversion id, conversion labels, production deployment |
| Google Consent Mode | **Functional** — default-denied pushed before any Google library loads, update pushed after the decision, signals mapped separately | `gp06-tag-runtime.spec.ts` checks 3–5 assert the order and the per-category mapping | Nothing further in code; it activates with whichever Google tag is enabled |

**Explicitly deferred, and not implemented:** advanced matching, enhanced conversions, offline
conversion upload, any transmission of customer email, phone, name or address (hashed or
otherwise), Google Ads server-side conversion upload, and any revenue or purchase value.

**YouTube:** there is deliberately no YouTube row. YouTube placements are bought through
Google Ads and attributed through Google Ads and campaign parameters. A separate "YouTube
pixel" does not exist as a product, and inventing one would measure nothing.

---

## 2. Configuration model

`marketing_integrations`, one row per destination (migration 0007):

| Column | Purpose |
| --- | --- |
| `key` PK | `meta_pixel`, `meta_capi`, `ga4`, `gtm`, `google_ads`, `google_consent_mode` |
| `mode` | `disabled` (default) · `test` · `live`. **The admin UI can only set `disabled` or `test`.** `test` is not a synonym for `disabled`: it runs every gate and builds the request, then records that it deliberately did not send it, so a mapping can be confirmed without activation. |
| `required_consent` | `analytics` or `marketing` — the category the enforcement reads |
| `surface` | `browser`, `server` or `both` |
| `public_id` | The published identifier, constrained by an id-shape `CHECK` |
| `credential_env` | Constrained to `^[A-Z][A-Z0-9_]{2,63}$` — **the name of an environment variable, never a token** |
| `event_map` | JSONB mapping registry events to platform event names. **Empty means "never configured", not "map nothing":** every row ships `{}`, and `toIntegration()` answers an empty map with the destination's entry in `DEFAULT_EVENT_MAP`. An administrator who edits the map overrides the default; a map that exists but omits an event refuses that event. Before this fallback no event was mapped for any destination, in the browser or on the server. |
| `last_checked_at`, `last_check_status`, `last_check_detail` | Diagnostics from the local configuration check |

### Credential handling

* Tokens live in the **server environment**. There is no column that can hold one: the
  `credential_env` `CHECK` rejects anything that is not an environment-variable name, so a
  token pasted into that field is refused rather than stored.
* The admin screen has **no token field at all**.
* `credentialPresence()` returns a boolean and a masked hint. No private value is ever returned
  by an admin page, written to a log, or included in a browser bundle.
* `publicConfig()` — what reaches the browser — contains only the public identifier, and only
  for a destination that is live, non-server-side, permitted by the visitor's consent, and
  actually has an id.
* **No field anywhere accepts HTML, JavaScript or a tracking tag.** Snippets are generated from
  a fixed template with the identifier escaped by `jsString()`.

### Id shapes

| Destination | Expected |
| --- | --- |
| Meta Pixel | 10–20 digits |
| GA4 | `G-XXXXXXXXXX` |
| GTM | `GTM-XXXXXXX` |
| Google Ads | `AW-123456789` |

---

## 3. Event mapping

### Meta Pixel

`page_view → PageView` · `service_view | product_view | project_view | case_study_view →
ViewContent` · `contact_link_click → Contact` · `lead_created → Lead`.

**Not mapped, on purpose:** nothing maps to `Purchase`, `InitiateCheckout` or any value-bearing
event. An inquiry is not a purchase and a qualified lead is not a sale. A unit test asserts that
no destination's map contains a value matching `purchase|revenue|value|subscribe`.

### Meta Conversions API

`lead_created → Lead`, `lead_qualified → Lead`. Shares the logical event id with the browser tag
so the platform *could* deduplicate.

> Deduplication has **not** been verified by Meta. It cannot be, without an authorized live
> test against a real account. The shared id is implemented; whether Meta accepts it is unknown.

The payload carries the event name, the shared event id and a server timestamp. It carries **no
`user_data` object** — no email, phone, name, address, reference code or internal id, hashed or
otherwise. Hashing personal information does not remove the need for consent, authorization and
a privacy review. Advanced matching and enhanced customer-data sharing are **disabled and
deferred**.

### GA4

`page_view → page_view` · entity views `→ view_item` · `cta_click → select_content` ·
`lead_created → generate_lead`. The tag is initialised with `send_page_view: false` so the
page view is sent once, by this system, rather than twice.

No personal information in any parameter, page location or user identifier. **No CRM reference
code or internal customer id is ever sent as a GA4 user identifier.**

### Google Tag Manager

The container is loaded only by the central engine, only when its required consent category is
permitted. Entering a container id does not by itself load anything: `publicConfig()` still
requires `mode = 'live'` and the permission. What the container does once loaded is outside this
system's control, which is why the activation checklist requires a tag-by-tag review before any
container is enabled.

### Google Consent Mode

| Signal | Mapped to |
| --- | --- |
| `analytics_storage` | analytics permission |
| `ad_storage`, `ad_user_data`, `ad_personalization` | marketing permission |
| `personalization_storage` | **always denied** |
| `functionality_storage`, `security_storage` | strictly necessary |

Analytics and marketing are mapped **separately**: allowing one never grants the other.
The default snippet sets every optional signal to `denied` and contains no `'granted'` at all —
asserted by a unit test. A **privacy-first basic** strategy is used: **no pre-consent cookieless
pings** are sent. No claim is made of Google platform certification or policy compliance; local
tests cannot establish either.

### Google Ads

`lead_created`, `lead_qualified`, `lead_converted` map to conversion actions. **No monetary
value, no revenue and no fake purchase value is sent.** Offline conversion upload and enhanced
conversions involving customer information remain disabled, pending separate review.

---

## 4. Delivery and retry

`marketing_deliveries`, unique on `(logical_event_id, destination)`.

| Field | Values |
| --- | --- |
| `status` | `pending` · `accepted` · `failed` · `skipped` · `disabled` |
| `transport` | `mock` · `stub` · `live` |
| `failure_category` | `not_configured` · `consent_denied` · `consent_withdrawn` · `disabled` · `validation` · `timeout` · `network` · `rejected` · `rate_limited` · `unexpected` |
| `attempts` | incremented on each attempt |
| `payload_digest` | so an identical retry is recognisable |

`deliver()` resolves, in order:

1. Unknown destination → `skipped / not_configured`.
2. `mode = 'disabled'` → `disabled`.
3. `mode = 'test'` → every remaining gate runs, the payload is built, and the outcome records
   what *would* have been sent — `transport = 'stub'`, detail "Test mode. The request was built
   for `Lead` and deliberately not sent." A test-mode delivery that could not be built reports
   why.
4. Consent denied or unresolved → `skipped / consent_denied`.
5. Credential required and absent → `failed / not_configured`, naming the variable.
6. Event not in the destination's map → `skipped / validation`. Never approximated to the
   nearest standard event.
7. Deduplication: an existing `accepted` row for this `(logical_event_id, destination)` answers
   from the record and sends nothing.
8. Endpoint resolution and the host allow-list (§5). A host outside it → `failed / validation`.
9. For an external host, the environment guard. Closed → `skipped / disabled`, detail "Held by
   the environment guard".
10. Execution: real `fetch`, `AbortController` timeout (default 3 s, clamped to 0.25–10 s),
    bounded attempts (default 2, clamped to 1–3), classification of the response.

**Retry policy.** 5xx and 429 are retried; 4xx is not, because a 4xx is the platform saying the
request is wrong and repeating it is noise. Between attempts the consent is re-read when a
`recheckConsent` callback is supplied, and a withdrawal in that window suppresses the retry.

**What is never recorded or logged.** The access token is added to the request body at the
moment of sending and is not part of the payload, the payload digest, the delivery row or any
log line. A vendor's error body is not echoed into the record — only its status code — because an
error body can quote the request back. A thrown transport error is reduced to a category and a
fixed sentence, never its own message.

* Consent is **rechecked immediately before delivery**, so a withdrawal between queueing and
  sending suppresses the send.
* No unbounded synchronous retry happens during inquiry submission. Delivery is never on the
  inquiry's critical path.
* **There is no durable background worker.** No in-process timer pretends to be one, and no
  claim is made that scheduled delivery or automatic retry is operational. A general-purpose
  automation engine is outside GP-06.

---

## 5. The environment guard

```
liveDeliveryPermitted() === (process.env.NODE_ENV === 'production'
                             && process.env.MARKETING_LIVE_DELIVERY === 'enabled')
```

Two conditions, both required. In development and in tests the first is false, so the guard is
closed whatever the variable says — asserted by a unit test that sets the variable to `enabled`
and still expects `transportFor() === 'mock'`. Values like `true`, `1`, `yes` and `ENABLED` are
all refused; only the exact string `enabled` counts.

Alongside it, a **host allow-list**: `ALLOWED_DELIVERY_HOSTS = ['graph.facebook.com']`. Any other
host is refused before a request is built, whatever a database row or an environment variable
asks for. The test seam is narrow by construction: `endpointOverride` is honoured only for a
loopback host *and* only together with `permitLoopbackDelivery`, so the suite can execute the
real transport against its own server on 127.0.0.1 while an external endpoint stays behind the
production guard. `gp06-delivery.test.ts` asserts all three refusals — override without the
permission, override to a non-loopback host, and an external endpoint with every other gate
satisfied.

The integrations screen and the diagnostics screen both state, in plain words, whether the guard
is open.

**No actual Meta, Google or other advertising-platform event has been transmitted by this
batch.** All development and automated testing used the mock transport.

---

## 6. Content Security Policy

Enabling a browser tag means permitting a third-party script origin. `TAG_ORIGINS` records the
origins each destination would need, so the policy change can be reviewed before, not after:

* Meta Pixel — `connect.facebook.net`
* GA4 / Google Ads / GTM — `www.googletagmanager.com`, `www.google-analytics.com`

**The runtime needs no `unsafe-inline`.** It creates `<script src>` elements for vendor
libraries and calls the vendor functions from module code; no string is evaluated and no inline
`<script>` is injected. The snippets in `tags.ts` remain the documented reference for each
vendor's published loader and are not executed by the site. This matters for the policy: a
future `script-src` can be tightened without needing an inline exception for tracking tags.

The current policy (`next.config.mjs`) is `frame-ancestors 'self'; object-src 'none'; base-uri
'self'` and sets no `script-src`. **Nothing in GP-06 weakened it**, and no directive was added,
because no tag is enabled. When one is enabled the change must be **origin-specific**: broad
`unsafe-inline` or an unrestricted external-script
permission is not an acceptable way to make an adapter work, and no TLS, authentication or
header protection may be weakened for one.
