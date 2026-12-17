# GP-06.4 — Marketing analytics metric dictionary

Every figure on the marketing dashboard, with its definition, its denominator where it is a
rate, its attribution model where it is attributed, and its date basis. Source of truth:
`src/lib/analytics/metrics.ts`.

**Date basis for everything below:** the selected period, bounded in SQL, with day boundaries in
**Asia/Dhaka** — the same business timezone GP-05 pinned, so a day here is the same day as on
the CRM dashboard.

---

## 1. The population, stated once

Two different populations appear on these pages and they are never blended:

| Population | Covers | Used for |
| --- | --- | --- |
| **Tracked, consented** | Only visitors who permitted analytics. A visitor who refused has no row in any of these tables. | Visitors, sessions, page views, CTA clicks, form starts, submit attempts, all session funnel stages, acquisition rows, landing pages |
| **All leads** | Every inquiry, consented or not. | Leads, tracked leads, untracked leads, qualified, converted |

The dashboard says "tracked" in the label of every metric from the first population. **There is
no all-visitors figure and no estimate of one**, and the share of visitors who refused is not
reported, because measuring it would mean tracking them.

---

## 2. Overview metrics

| Metric | Definition | Denominator | Population |
| --- | --- | --- | --- |
| Tracked unique visitors | Distinct visitor identifiers with activity in the period. | — | tracked |
| Tracked sessions | Sessions started in the period. A session ends after the configured inactivity timeout (**30 minutes** by default). | — | tracked |
| Page views | `page_view` events in the period, one per route opened including client-side navigation. | — | tracked |
| Eligible CTA interactions | `cta_click` events — a click on an approved call to action, **not** a form submission. | — | tracked |
| Form starts | `form_start` events — the first focus of the inquiry form in a session. | — | tracked |
| Submit attempts | `form_submit_attempt` events. An attempt, which may have failed validation. **Not a lead.** | — | tracked |
| Successful leads | Inquiries received in the period, read from the CRM. | — | all leads |
| Tracked leads | Leads in the period with a visitor association. | — | all leads |
| Untracked leads | Leads in the period with no visitor association. Not "from nowhere": the visitor had not permitted analytics, or arrived before tracking existed. | — | all leads |
| Qualified | Leads received in the period that have reached Qualified, by the qualified-on date. | — | all leads |
| Converted | Leads received in the period now marked Converted. **A recorded business outcome, not a payment.** | — | all leads |
| Session to lead | Tracked leads ÷ tracked sessions, both within the period. | tracked sessions | tracked only — comparable only within the consented population |
| Visitor to lead | Tracked leads ÷ tracked visitors, both within the period. | tracked visitors | tracked only |

Empty states are honest: when nothing has been measured, the page says nothing has been
measured rather than showing zeros as if they were findings.

---

## 3. Acquisition

`/admin/marketing/acquisition`. Rows are sessions grouped by source, medium, campaign and
referring host, filterable by period.

**Attribution model: session touch.** A lead is counted against the campaign of the session that
submitted it. First touch is recorded per lead in `lead_attribution` and shown on the lead
itself; it is deliberately **not** added to these figures. Only one model contributes to any
total, so no lead is counted twice.

| Column | Definition |
| --- | --- |
| Sessions | Tracked sessions whose acquisition columns match the row. |
| Leads | Leads whose submitting session matches the row. |
| Converted | Of those leads, the ones now marked Converted. |
| Session to lead | Leads ÷ sessions, within the row. |
| How it was known | The session's `provenance`. **`unknown` is never shown as direct.** |

"(not set)" means the parameter was absent from the arriving request. It is not a claim about
direct traffic.

---

## 4. Conversion funnel

`/admin/marketing/funnel`. Seven entries, each labelled with its **reporting unit**, because
they are not all counted in the same thing.

| # | Stage | Unit | Definition |
| --- | --- | --- | --- |
| 1 | Tracked sessions | sessions | Sessions started in the period. |
| 2 | Looked at something specific | sessions | Sessions with ≥1 service, product, project or case-study view. |
| 3 | Clicked a call to action | sessions | Sessions with ≥1 `cta_click`. Not every lead passes through one. |
| 4 | Started the form | sessions | Sessions with ≥1 `form_start`. |
| 5 | Attempted a submission | sessions | Sessions with ≥1 `form_submit_attempt`. Not leads. |
| 6 | Leads | leads | Inquiries received in the period — consented or not. |
| 7 | Qualified / Converted | leads | By the CRM's own dates. |

Two rules the page states on its face:

* **These are independent stage totals, not an ordered path.** A session that submitted without
  ever clicking a CTA appears in stage 5 and not in stage 3, so a later number can exceed an
  earlier one. That is the data, not a bug.
* **Raw event counts and unique-session counts are never mixed without a label.** Stages 2–5
  count *distinct sessions in which the event occurred*, not the number of events.

A step-to-step percentage is shown only between two stages that share a unit, and is labelled as
a ratio of totals. Between a session stage and a lead stage, the page says explicitly that no
ratio is shown and why.

---

## 5. Landing pages

`/admin/marketing/landing-pages`. "Landing path" is the first path of a tracked session.

| Column | Definition |
| --- | --- |
| Sessions started | Tracked sessions whose `landing_path` is this path. |
| Page views | All `page_view` events for this path, including views later in a session. |
| Leads | Leads whose submitting session landed on this path. |
| Session to lead | Leads ÷ sessions started. |

Paths are stored without their query string, so two visits to one page from different campaigns
share a row. Acquisition separates them by campaign.

This is a report over the pages the CMS already has. **GP-06 builds no campaign landing-page
CMS**; editing stays in Website content.

---

## 6. Campaign performance

`/admin/marketing/campaigns` (GP-05, unchanged) plus the campaign columns on Acquisition.
Lead counts per campaign, from real lead records.

**Never fabricated, shown as "Not measured by this system":** advertising impressions ·
advertising clicks · advertising spend · cost per lead · cost per acquisition · return on ad
spend · revenue · profit. None of these exists anywhere in this system and no authorized source
for them has been connected. They appear as unavailable cards with that reason, not as zeros.

---

## 7. Consent and tracking coverage

`/admin/marketing/diagnostics`.

| Figure | Definition |
| --- | --- |
| Consent decisions in force | Live rows in `consent_records`. **Decisions, not people:** a browser that has never been asked has none. |
| Analytics permitted / Marketing permitted | Of those decisions. |
| Withdrawals recorded | Decisions whose source was a withdrawal. |
| Visitors, sessions, events | Row counts, withdrawn visitors excluded. |
| Tracked / untracked / campaign-attributed / historical unknown leads | The four lead populations, counted separately. |
| **Consent acceptance rate** | **Not measured.** Calculating it would require counting visitors who refused, and refusing visitors are not counted. The card states this rather than omitting the question. |

---

## 8. Campaign link generator

`/admin/marketing/links`. Builds a tagged URL to a path on this site. Eight presets: Facebook,
Instagram, Google Ads, YouTube, organic social, email, referral, custom.

* The destination must be a **path on this site** — absolute URLs, protocol-relative paths and
  anything containing `:` are refused, so a stored destination cannot become somebody else's
  redirect.
* UTM values are restricted to `[A-Za-z0-9._~ -]`, and the URL is assembled with
  `URLSearchParams`, so a space or an ampersand is encoded rather than becoming a parameter.
* Source and medium are required.
* **No field takes a person's name, email, phone number or reference code.** A campaign link is
  published; anything in it is published with it.
* **A generated link is not a live advertising campaign.** It books nothing, funds nothing and
  sends nothing to any platform. The page says so twice.

---

## 9. Query behaviour

All queries are server-side, parameterised, bounded by the selected period, and limited (50
acquisition rows, 30 landing rows, 25 diagnostic events, 100 saved links). There is no unbounded
event query on any page. The indexes added by migration 0006 cover the time, name, session,
campaign and landing-path access paths these pages use.

---

## 10. Relationship to the GP-07 reports

GP-07.1 added five report screens under `/admin/reports`. They do **not** redefine anything in
this dictionary — they reuse the same functions, so a figure that appears in both places is the
same figure computed once:

| Layer | Window | Where the definition lives |
| --- | --- | --- |
| Marketing pages (`/admin/marketing/*`) | relative periods (7 / 30 / 90 days) | this document |
| Reports (`/admin/reports/*`) | an explicit date range plus the previous window of equal length, on Asia/Dhaka boundaries | `GP-07-BUSINESS-INTELLIGENCE-SPEC.md` |

Shared implementations: `landingPerformance` and the acquisition grouping in
`src/lib/analytics/metrics.ts`; `rate()` and the stage counts in `src/lib/crm/metrics.ts`; the
published-interest SQL in `src/lib/crm/intents.ts`. The two layers differ only in how the window
is chosen and in that the reports show a comparison column.

**The one rule both layers share:** a zero denominator renders as an em dash with its reason,
never as 0%. **Neither layer produces revenue, spend, ROAS, CAC or lifetime value** — the
system records no financial data, and the acquisition report states that where a spend column
would otherwise sit.
