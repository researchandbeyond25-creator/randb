# GP-05 — Campaign Attribution Specification

**Implemented in:** `src/lib/crm/attribution.ts` (capture and classification),
`src/lib/campaign.ts` (carrying parameters through the site, pre-GP-05),
`src/app/api/inquiries/route.ts` (persistence), `db/migrations/0004-lead-management.sql`
(storage and limits).

---

## 1. What was missing, and what GP-05 adds

The website already carried UTM parameters from page to page and language to language, and
the inquiry form already appended them to its POST. What was missing was the last step:
**nothing stored them**, so a paid click that became a customer looked exactly like a direct
visit.

GP-05 adds that step, and nothing more.

---

## 2. What is captured

One row in `lead_attribution` per lead, written at capture time.

| Field | Source | Cap |
| --- | --- | --- |
| `utm_source` | query string | 150 chars |
| `utm_medium` | query string | 150 |
| `utm_campaign` | query string | 150 |
| `utm_content` | query string | 150 |
| `utm_term` | query string | 150 |
| `referrer_host` | `Referer` header, **host only** | 253 |
| `landing_path` | the page the visitor first arrived on, path only | 300 |
| `submit_path` | the page the form was submitted from, path only | 300 |
| `provenance` | derived — see §4 | enum |
| `captured_at` | server clock | — |

Also stored on the lead itself, for filtering and display:

| Field | Meaning |
| --- | --- |
| `inquiries.source` | `campaign` / `referral` / `direct` / `manual` / `unknown`, derived from provenance |
| `inquiries.source_detail` | A short human string, e.g. `facebook / cpc`. Empty when nothing was captured — never invented. |
| `inquiries.intent` | Which call to action the visitor used (one of eight) |
| `inquiries.interest_type` / `interest_id` / `interest_title` | Which record they were enquiring about |
| `inquiries.created_at` | The capture timestamp |

---

## 3. What is deliberately not captured

* **No persistent anonymous visitor identifier.** No cookie, no `localStorage` value, no
  visitor id, no device id, no fingerprint.
* **No cross-session stitching.** Attribution is a property of one lead, captured from the
  one request that created it. First-touch session history, click IDs and consent-controlled
  tracking are GP-06's work and need consent infrastructure this site does not have.
* **No third-party tags.** No Meta Pixel, no Meta Conversions API, no GA4, no Google Tag
  Manager, no Google Ads tag, no advertising SDK of any kind. The repository contains no
  such script and no integration point for one.
* **No query strings.** `cleanPath()` drops everything after `?` or `#`. That is where
  tokens, session identifiers and personal data live; the path answers "which page were they
  on" without them.
* **No full referrer URL.** Only the host. A full referrer can carry a search query, a
  session token or a path that identifies a person, and none of that is needed to know that
  a lead came from a particular site.
* **No raw IP address as an identity.** `inquiries.ip_address` predates GP-05, is used for
  rate limiting only, and is untouched by this batch. It is not joined to attribution and
  not shown as a customer identity.
* **No customer information sent to any advertising platform.** There is no outbound
  integration to send it to.

---

## 4. Provenance — the distinction this spec exists for

`provenanceOf()` classifies how the source was determined. This is the part usually lost, and
the brief's central requirement: **missing attribution is not confirmed direct traffic.**

| Value | Condition | Shown as | Meaning shown to the owner |
| --- | --- | --- | --- |
| `campaign` | any UTM field non-empty | Campaign link | The visitor arrived on a link carrying campaign parameters. |
| `referrer` | no UTM, but a referring host was known | Referring site | No campaign parameters, but the browser reported which site they came from. |
| `direct` | no UTM, no referrer, **but a landing or submit path was observed** | Opened directly | Neither campaign parameters nor a referring site — typed, bookmarked, or from an app that sends no referrer. |
| `manual` | recorded by an administrator after the fact | Entered by an administrator | Recorded by an administrator after the fact, not observed by the website. |
| `unknown` | nothing captured at all | Not captured | This lead arrived before the website captured attribution. **It is not known to be direct traffic.** |

The order matters: `direct` is only claimed when the website *actually observed* a visit with
no campaign parameters and no referrer, which requires knowing the page they landed on or
submitted from. With no observation at all the answer is `unknown`.

Every pre-GP-05 inquiry is `unknown`, written by the 0004 backfill as one explicit row each —
so the campaign report can distinguish "we did not measure this" from "this visitor came
directly". The attribution screen shows the meaning text above beside every provenance count,
so the distinction survives contact with a reader.

An administrator may set a lead's source by hand (`setLeadSource`), which records provenance
`manual` and an activity row. A hand-entered source is never presented as an observation.

---

## 5. Preserving campaign context through the site

| Hop | How context survives |
| --- | --- |
| Internal navigation | `campaignQuery` / `campaignParams` rebuild the same five keys onto internal links |
| Language switch (`/` ↔ `/en`) | The language switcher carries the campaign query |
| Detail page → inquiry form | `inquiryHref()` merges the campaign string with `intent` and `interest`, campaign parameters first and the `#inquiry` fragment last |
| Form submission | The form posts the values it was rendered with |

**A known value is never overwritten with an empty one.** `captureAttribution()` takes a
`known` object — attribution the form had already collected on an earlier page — and for each
field uses the request's value *or* the known one:

```ts
out[key] = read(key) || cleanUtm(input.known?.[key]);
```

This is the rule that keeps a campaign from being lost when the visitor switches language or
reads the privacy policy before submitting.

---

## 6. Treating these values as hostile

A UTM value is whatever an attacker put in a link they sent somebody. Every one of the eight
fields is:

* **length-capped**, in `cleanUtm` / `cleanReferrerHost` / `cleanPath` *and again* by a
  database `CHECK` (`lead_attribution_lengths`), so a bypassed validation layer still cannot
  write an oversized row. Verified: a 150-character campaign is accepted and a 400-character
  one is refused at the database.
* **stripped of control characters** (`\u0000`–`\u001f`, `\u007f`). Removed rather than
  rejected: a stray tab from a copy-pasted link should not lose a real campaign name.
* **stored as text and only ever rendered as text.** Never interpolated into SQL (all eight
  are bound parameters), never into a URL, never into HTML.

`cleanReferrerHost` additionally rejects anything that is not a bare hostname
(`/^[a-z0-9.-]+$/`), rejects non-HTTP(S) schemes, and **drops same-site referrers** — this
website sending a visitor to its own form is not a referral.

`cleanPath` rejects anything that is not a same-site absolute path: a protocol-relative
`//evil.example` is refused (it is an off-site URL in path clothing), as is any path
containing a control character or a backslash.

---

## 7. Validation of the record reference

The `interest` parameter (`kind:id`, e.g. `product:12`) is attacker-controlled and selects a
table, so it is validated in three steps (`resolveInterest`):

1. **The kind selects the table; the kind is never the table.** A request names one of four
   keys, and the key indexes a constant `INTEREST_KINDS` map. No part of the request text
   reaches the SQL — only the id, as a bound parameter.
2. **Only published records resolve.** An unpublished draft is not visible to the visitor, so
   a lead claiming to be about one is either a stale link or someone probing for record ids.
   Products, projects and case studies must satisfy the GP-04 rule
   (`status = 'published' AND published_snapshot IS NOT NULL`); services must be active.
3. **An unresolvable reference is dropped, not rejected.** The lead is still captured, just
   without a reference. The person filling in the form has done nothing wrong, and their
   enquiry matters more than its label.

The title is snapshotted onto the lead at capture, so unpublishing the product later does not
erase what the lead was about. A `CHECK` requires `interest_type` and `interest_id` to be
present or absent together, so a half-parsed reference can never be stored.

---

## 8. What the attribution reports can and cannot say

On `/admin/marketing/attribution` and `/admin/marketing/campaigns`:

**Reported** — attribution coverage (captured vs. not captured), provenance distribution with
its meanings, source mix, interest demand, leads per campaign, and per-campaign cohort rates
(reached qualified, converted) over a chosen period.

**Explicitly shown as unavailable, with a reason, rather than omitted or zeroed:**

| Not reported | Why |
| --- | --- |
| Website visitors | No visitor data exists, and collecting it would require the anonymous tracking this batch forbids |
| Visitor conversion rate | Needs a visitor denominator |
| Advertising impressions, clicks | Needs an advertising account integration |
| Advertising cost, cost per lead, cost per acquisition | Needs spend data |
| Return on ad spend | Needs both spend and revenue |
| Revenue, profit | This system holds no financial records |

Per-campaign rows count only leads whose provenance is `campaign`; leads with no attribution
are never attributed to a campaign to make a number look better. Rates with a zero
denominator render as "no leads in this period", not 0%.

---

## 9. Data protection summary

| Requirement | How it is met |
| --- | --- |
| Length limits | Validation **and** database `CHECK`s |
| UTM and referrer treated as untrusted | Control characters stripped, host/path shape enforced, bound parameters only |
| No sensitive URL query strings stored | `cleanPath` drops everything from `?` onward |
| No authentication tokens stored | Follows from the above — no query, no fragment, no full referrer |
| No unnecessary personal information | Only host and path; no full referrer URL, no visitor id |
| No raw IP as identity | `ip_address` untouched, rate limiting only |
| No transmission to advertising platforms | No such integration exists |

Privacy documentation should record that the website stores, per inquiry: the five campaign
parameters from the link used, the referring site's hostname, the two same-site page paths,
and the time — all for the purpose of understanding which marketing reached a customer, and
retained under the existing inquiry retention policy.
