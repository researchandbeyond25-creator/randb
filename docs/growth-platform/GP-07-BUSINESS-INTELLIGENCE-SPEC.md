# GP-07 — Business intelligence: report specification

**Batch:** GP-07, Campaign Ready Release v1.0, Batch 7. **Module:** GP-14.
**Date:** 2026-12-17. **Local development only.**

This document is the authoritative definition of every figure the reporting workspace
shows. Where a figure already had a definition — in `GP-05-LEAD-LIFECYCLE-AND-QUALIFICATION.md`
or `GP-06-MARKETING-ANALYTICS-METRIC-DICTIONARY.md` — that definition still governs and is
referenced rather than restated. There is one definition per metric in this system.

---

## 1. What the workspace is, and what it is not

`/admin/reports` extends the existing dashboard. It does not replace it and does not
compete with it:

| Surface | Window | Purpose |
| --- | --- | --- |
| `/admin` (GP-03/05/06) | relative, e.g. "last 30 days" | what is happening now |
| `/admin/marketing/*` (GP-06) | relative | campaign and channel operation |
| `/admin/reports/*` (GP-07) | **explicit date range** | comparison over a period |

The difference matters. "Last 30 days" is computed from `now()`, so it moves between two
people opening the same screen and cannot be compared with anything. A report needs a first
day, a last day, and an equivalent previous window. Both layers exist, neither duplicates
the other's metric definitions, and both read the same functions in `src/lib/crm/metrics.ts`
and `src/lib/analytics/metrics.ts`.

### Not produced, anywhere, by anything

Revenue, profit, advertising spend, ROAS, CAC, customer lifetime value, payment data, order
value, margin, forecast. This system holds **no financial records at all**. Where a report
would naturally show one of these, it shows the words *not recorded* instead. The
acquisition report says so on the page, next to where a spend figure would otherwise sit.

---

## 2. Date ranges

Implemented in `src/lib/bi/range.ts`. Covered by `tests/unit/gp07-reporting-and-seo.test.ts`.

* Every boundary is an **Asia/Dhaka calendar day**. `BUSINESS_TZ` in `src/lib/crm/leads.ts`
  is the single source of that timezone; this module imports it rather than restating it.
* `from` is inclusive at 00:00 local; `to` is inclusive of its whole day. The SQL expresses
  that as a half-open interval — `col >= from AT TIME ZONE 'Asia/Dhaka' AND col < (to + 1)
  AT TIME ZONE 'Asia/Dhaka'` — so an index on the timestamp column is still usable. Casting
  the column to a local date per row would force a sequential scan.
* Presets: today, last 7 / 30 / 90 days, this month, last month, last 12 months.
* **Maximum span: 400 days** (`MAX_RANGE_DAYS`). An over-long range is trimmed from the
  start, keeping the end the reader asked for. No report query is unbounded.
* A hand-edited query string always resolves to something: a reversed pair is swapped, an
  unparseable date falls back to the 30-day preset. A report screen that refuses to draw
  because a URL was edited helps nobody.

### The comparison

`previousRange(range)` is **the same number of days, ending the day before `from`**. Same
length, immediately before, every time. Comparing a 30-day window against a calendar month,
or against "the same window last year", produces a percentage that looks precise and means
nothing. Every comparison is labelled with its actual dates so the reader can see what is
being compared.

A change is shown as a count difference and, where a denominator exists, as a percentage of
the previous figure. When the previous figure is zero, **no percentage is shown** — a change
from 0 to 4 is not "+400%", it is "4, from none".

---

## 3. The reports

### 3.1 `/admin/reports` — management overview

| Figure | Definition | Date basis | Denominator |
| --- | --- | --- | --- |
| Enquiries | rows in `inquiries` created in the range | `inquiries.created_at` | — |
| Qualified | enquiries whose `qualified_at` falls in the range | `qualified_at` | — |
| Converted | enquiries whose `converted_at` falls in the range | `converted_at` | — |
| Conversion rate | converted ÷ enquiries, both **in the same range** | mixed, stated on the page | enquiries in range |
| Published content | active services, and products / projects / case studies whose status is published | none — a snapshot, not a period | — |

Two honesty notes carried on the page itself:

* The conversion rate is a **period rate, not a cohort rate**. The enquiries counted in the
  numerator are not necessarily the ones in the denominator: a lead that arrived in March
  and converted in April is counted in April's numerator and March's denominator. A true
  cohort rate is on the lead performance report, where it is labelled as one.
* Content counts are a snapshot of now, not of the range. They come from
  `INTEREST_KINDS[...].publishedSql` (GP-05), so "published" means exactly what it means on
  the public site — there is no second rule here that could drift from it.

### 3.2 `/admin/reports/leads` — lead performance

* **Cohort conversion**: of the enquiries that *arrived* in the range, how many have since
  converted. Denominator: enquiries created in the range. This figure keeps changing after
  the period ends, which the page states.
* **Stage distribution**: current stage of enquiries created in the range. A snapshot
  column, labelled as one, beside the cohort columns.
* **Time to first contact** and **time to conversion**: medians, in whole days, over
  enquiries in the range that have the relevant timestamp. Enquiries without it are excluded
  from that median and the excluded count is shown — a median over "everyone, treating
  missing as zero" would be a different and false number.
* **Source and intent breakdowns**: from `lead_attribution` and `inquiries.intent`, using
  GP-05's `sourceFor` and `intentLabel`. Shares are of enquiries in the range **that have an
  attribution row**, and the page says how many do not.

`rate()` from `src/lib/crm/metrics.ts` returns `null` for a zero denominator, and every
screen renders `null` as an em dash with an explanation, never as 0%.

### 3.3 `/admin/reports/acquisition` — acquisition and demand

The one report with two different populations in it, which the page states in a warning
before any figure:

* **Sessions** are counted only for visitors who **permitted analytics**. A visitor who
  declined is not counted anywhere, and is not secretly counted to work out an acceptance
  rate (GP-06 forbids that explicitly).
* **Enquiries** are counted for **everybody**, because submitting a form is the visitor
  telling the business who they are. Consent governs analytics, not the business record of
  a request the customer deliberately made.

Therefore *enquiries ÷ sessions* is **not** a conversion rate and is not presented as one.
The report shows both counts, the count of enquiries with attribution, and an explicit
"Advertising spend: not recorded".

The landing-page table reuses `landingPerformance` from `src/lib/analytics/metrics.ts`,
which has its own fixed 30-day window. Rather than duplicate that query with a range, the
table states that it uses the marketing module's own window. One definition, in one place,
with the difference made visible.

### 3.4 `/admin/reports/team` — team workload

* **Cohort columns**: enquiries assigned to each administrator that arrived in the range.
* **Snapshot columns**: what each administrator currently holds, regardless of range.
* The two are in separate, labelled column groups.
* The page carries a "How to read this" panel stating that conversion here is not a score:
  ownership changes, leads differ, and the system holds no measure of difficulty. There are
  no timesheets, no activity scores and no productivity ranking, because this system records
  none of the inputs any of those would need.

### 3.5 `/admin/reports/operations` — operations health

Checks grouped critical / warning / info: overdue follow-ups, leads with no owner, leads with
no contact recorded, failed notification deliveries, unresolved communication failures,
templates active without both languages, redirect problems, consent configuration.

"What this page does not check" is on the page: production, scheduled cleanup (there is no
scheduler), inbox delivery, and search-engine indexing.

---

## 4. Permissions and record-level scope

Every report page calls `requirePermission('reports.view')` (the dashboard group's key as
registered in `db/access-registry.json`) before any query runs. A report is not a way around
the lead scope:

* Lead-level drill-downs link into `/admin/leads/<id>`, which applies `canReachLead` and
  answers 404 for a lead outside the reader's scope.
* Aggregate counts are not scope-filtered, and this is deliberate and documented: a count of
  enquiries in a period is not a record. No report exposes a name, an address, a phone
  number or an enquiry description. The one place a report shows anything lead-specific is
  the reference code in a drill-down link, and the destination enforces reach.

An **Analyst** role preset exists with the reporting permissions and **no** lead-detail
permission, so an analyst sees every figure and no customer.

---

## 5. Query cost

* Every query is bounded by the date range, and the range is bounded to 400 days.
* Every table in a report has an index on the timestamp the report filters on.
* No report issues a query per row. Breakdowns are `GROUP BY` queries; the page assembles
  them, and the number of queries per page is fixed, not proportional to the data.
* Content counts are four `COUNT(*)` queries over small tables.

---

## 6. Provenance of every figure

No figure in this workspace is estimated, modelled, extrapolated or projected. Each one is a
count, a sum, a median or a ratio of two counts, over rows this system holds. Where a
question cannot be answered from those rows, the screen says the figure is not recorded
rather than producing a plausible number.
