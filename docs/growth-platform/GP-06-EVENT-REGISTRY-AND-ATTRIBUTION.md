# GP-06.2 — Event registry and attribution behaviour

Source of truth: `src/lib/analytics/events.ts` (the registry) and
`db/migrations/0006-visitor-intelligence.sql` (`analytics_event_types`, the foreign key that
makes an unregistered name impossible to store).

---

## 1. The thirteen events

| Name | Category | Needs | Source | What it means — and what it does not |
| --- | --- | --- | --- | --- |
| `page_view` | page | analytics | browser | A page was opened by a consented visitor. |
| `service_view` | engagement | analytics | browser | A service detail page was opened. |
| `product_view` | engagement | analytics | browser | A product detail page was opened. |
| `project_view` | engagement | analytics | browser | A project detail page was opened. |
| `case_study_view` | engagement | analytics | browser | A case study was opened. |
| `cta_click` | intent | analytics | browser | An approved call-to-action was clicked. **Not** a form submission. |
| `consultation_start` | intent | analytics | browser | The consultation flow was started. |
| `form_start` | intent | analytics | browser | The inquiry form was focused for the first time this session. |
| `form_submit_attempt` | intent | analytics | browser | A submission was attempted. It may have failed validation; **it is not a lead**. |
| `contact_link_click` | intent | analytics | browser | A WhatsApp, email or phone link was opened. **Not** a conversation and **not** a reply. |
| `lead_created` | conversion | analytics | **server only** | The server stored an inquiry. One per lead, and only ever one. |
| `lead_qualified` | lifecycle | analytics | **server only** | An administrator marked a lead qualified. |
| `lead_converted` | lifecycle | analytics | **server only** | An administrator marked a lead converted. **It is not a confirmed payment.** |

The three authoritative events are refused if a browser claims them, whatever it sends: whether
a lead exists is something this database knows and a visitor's browser does not.
`isClientEvent()` returns false for all three, and `/api/analytics` rejects them before any
other validation.

---

## 2. Property allowlist

`ALLOWED_PROPS` names the permitted keys per event; `PROP_RULES` restricts the values to closed
vocabularies.

| Key | Allowed values |
| --- | --- |
| `locale` | `bn`, `en` |
| `cta` | the approved CTA identifiers |
| `position` | the approved placements |
| `intent` | the GP-05 intent vocabulary |
| `outcome` | the approved outcomes |
| `channel` | `whatsapp`, `email`, `phone` |
| `entity_type` | `service`, `product`, `project`, `case_study` |
| `entity_id` | a positive integer |

Anything else is dropped. Not escaped, not truncated — dropped. There is no free-text property
in the registry, which is what makes "we never capture form contents" a structural claim rather
than a promise.

### Paths

`safePath()` removes the query string **and** the fragment entirely, rejects protocol-relative
paths and control characters, reduces an absolute URL to its path (dropping the host), and caps
at 300 characters. An allowlist of "safe" query parameters was deliberately not built: it would
be a list somebody has to keep correct forever, and the first mistake puts a reference code or
an email address in the events table.

`safeReferrerHost()` keeps a hostname and nothing else — never the referring path.

---

## 3. The collection endpoint

`POST /api/analytics`, `src/app/api/analytics/route.ts`.

| Protection | Value |
| --- | --- |
| Same-origin | required when an `Origin` header is present |
| Body cap | 16 KiB |
| Batch cap | 20 events |
| Rate limit | 120 requests / 10 minutes per client |
| Consent | read from the server's own signed cookie; `204` with no body when denied |
| Event names | registry only |
| Authoritative events | refused from a browser |
| Timestamps | server's own |
| Deduplication | `event_id` UNIQUE, `ON CONFLICT DO NOTHING` |
| Failure | never throws into the page; every path returns JSON or `204` |

An analytics failure cannot break navigation or an inquiry: the tracker swallows every error,
and the inquiry route's association block only logs.

---

## 4. The browser tracker

`src/components/site/analytics/Tracker.tsx`.

* Starts **only** on an `rb:consent` event with a resolved decision. Never on mount, never on a
  timer.
* **Two permissions, two sinks, one piece of detection.** `enabled` (analytics) governs whether
  anything is sent to this site's endpoint; `detect` (analytics **or** marketing) governs whether
  the listeners do anything at all. A visitor who allows marketing and refuses analytics has
  their pixel working and nothing written to this database. The detection is written once and
  both sinks read it, rather than being duplicated inside the advertising runtime.
* Queues and flushes with `keepalive`, so a navigation does not lose the last event.
* Sends: `page_view` (plus an entity view read from a `[data-entity-type][data-entity-id]`
  marker), `cta_click`, `contact_link_click` (channel derived from the href scheme),
  `form_start` (first focus inside the inquiry form), `form_submit_attempt`.
* Captures the acquisition context once per tab in `sessionStorage` under `rb:acq`.
* Stops and clears its queue on withdrawal or a stale decision. The last-path marker is reset at
  the same time, so a visitor who withdraws and permits again on the same page is counted from
  that point rather than silently skipped.
* A client-side navigation goes through the same `send`, so there is one place a page view is
  counted and the advertising runtime sees route changes too.

### 4.1 The in-page channel

Every event the tracker records is also dispatched as a `window` CustomEvent named `rb:event`.
It is not a network request and not a record: it exists so the advertising runtime
(`src/components/site/marketing/TagRuntime.tsx`) can apply **its own** per-destination permission
to the same detected events. The runtime's own configuration comes from `/api/marketing/tags`,
which the server answers from its signed consent cookie; an unresolved, stale or refused decision
returns an empty list, as does the shipped all-disabled configuration.

### 4.2 The shared event id

One fact, one id, three surfaces. `leadEventId(event, inquiryId)` is the same derivation as the
analytics event id — a hash of the fact, not the inquiry id, so nothing legible about the CRM
reaches a vendor. The row in `analytics_events`, the `marketing_deliveries` record and the
browser tag's `eventID` all carry that value, which is what lets a platform deduplicate the
browser event against the server event. The id is returned to the browser **only** when marketing
permission is in force; otherwise the inquiry response carries `leadEvent: null`.

---

## 5. Attribution

### Touches

| Touch | Where it lives | Rule |
| --- | --- | --- |
| First touch | `lead_attribution.first_touch_*` | Written once. **Never overwritten.** |
| Most recent touch | `lead_attribution.last_touch_*` | Updated, but never with empty parameters over known values. |
| Current session | `visitor_sessions` | The session's own acquisition columns. |
| Conversion touch | `lead_attribution` (GP-05 columns) | The parameters present on the submitting request. Unchanged by GP-06. |

Each carries the five UTM fields, a sanitised referring host, a safe landing path, a timestamp
and a provenance.

### Provenance vocabulary

`campaign` · `referrer` · `direct` · `manual` · `unknown`.

**`unknown` is never reported as `direct`.** A lead or session whose origin was not observed is
reported as not known, which is a different and honest claim. The acquisition report prints
"(not set)" for a missing parameter and shows the provenance beside it so the two cannot be
confused.

### Click identifiers

`gclid`, `gbraid`, `wbraid`, `fbclid` are persisted **only when marketing permission exists**.
They are treated as untrusted input, length-capped at 200, and nullable. No identifier is ever
invented, and their presence is not reported as verified paid traffic — only as the identifier
having been present on the arriving request.

### Idempotency

`lead_created`, `lead_qualified` and `lead_converted` use a deterministic event id derived from
the event name and the lead id, against a UNIQUE column. Replaying them changes nothing.
