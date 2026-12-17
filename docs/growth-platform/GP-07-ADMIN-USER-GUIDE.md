# GP-07 — Admin guide: reports, SEO, communication and access

**Batch:** GP-07, Campaign Ready Release v1.0, Batch 7.
**Date:** 2026-12-17.

A guide to the screens this release adds. It assumes the GP-04, GP-05 and GP-06 guides for
content, leads and marketing.

---

## Reporting

### Where to start — `Reports → Management overview`

Five figures for a date range you choose, each with the same range immediately before it for
comparison. Pick a preset or type two dates. The longest range you can ask for is 400 days.

Things worth knowing before you read a number:

* **Every date is a Bangladesh date.** A enquiry that arrived at 11pm on the 5th counts on
  the 5th, not on the 6th.
* **The comparison is always the same length, immediately before.** Thirty days are compared
  with the thirty days before them, never with a calendar month or with last year.
* **A change from nothing is not a percentage.** Going from 0 to 4 shows as "4, from none",
  because "+400%" would be meaningless.
* **The conversion rate here is a period rate.** The enquiries that converted in March are
  not necessarily the ones that arrived in March. For "of the enquiries that arrived, how
  many converted", use the lead performance report, where that is what the figure means.

### `Reports → Lead performance`

Cohort conversion, stage distribution, median time to first contact and to conversion, and
breakdowns by source and intent.

Medians exclude enquiries that have no relevant date, and the screen says how many were
excluded. Treating a missing date as zero would produce a different and false number.

### `Reports → Acquisition and demand`

Read the warning at the top before the figures. **Sessions count only visitors who permitted
analytics. Enquiries count everybody.** The two populations are different, so dividing one by
the other is not a conversion rate and the screen does not present one.

Advertising spend says **not recorded**, and always will: this system holds no financial
records. There is no ROAS, no cost per lead and no customer lifetime value anywhere in it.

### `Reports → Team workload`

Who holds what, and what arrived in the range for each person. The columns are in two
labelled groups, cohort and snapshot, because they answer different questions.

Conversion on this screen is **not a score**. Ownership changes, leads differ, and this
system holds no measure of how hard any of them were. There are no timesheets.

### `Reports → Operations health`

Things to act on, grouped by how much they matter. What it does **not** check is listed on
the page: production, scheduled cleanup, whether an email reached an inbox, and whether
Google has indexed anything.

---

## SEO

### `SEO → Site defaults`

The title ending, the fallback description, the default sharing image, and the business
identity that appears in structured data. Profile links must be `https`, up to ten.

Turning **structured data** off here stops every JSON-LD block on the site. Nothing here
promises a rich result in Google — valid structured data describes the page; what a search
engine does with it is that search engine's decision.

### `SEO → Page metadata`

The eight fixed routes: the homepage, the four collections and the three legal pages.

Each route's editor shows a **preview in both languages**, with the source of every decided
field printed beneath it — "title: route override", "description: site default", and so on.
That tells you which of five places to edit instead of guessing.

Where a field is empty everywhere, it is **left out** rather than invented. An empty
description is better than a made-up one: the search engine writes a snippet from the page,
which is more accurate than a sentence this system guessed.

You cannot mark a route as hidden from search engines *and* keep it in the sitemap. The save
is refused, because that tells a crawler two different things.

Products, services, projects and case studies keep their SEO fields on the content record
itself, edited on the content screen. This workspace did not move them.

### `SEO → Redirects`

For when a page's address changes. Both paths must be on this site — a redirect can never
point at another website, and the database refuses one that tries.

* **Permanent** sends 308, **temporary** sends 307. These are the modern equivalents of 301
  and 302 and a search engine reads them the same way.
* A redirect only fires when nothing else matches, so it can never hide a real page.
* A **chain** (`a → b → c`) is flagged, not blocked. Point the first rule straight at the
  final destination to save your visitor a request.
* A **loop** is refused outright.
* Disabling a rule keeps it and its history; deleting it keeps the history too.

### `SEO → Diagnostics`

Problems found by comparing this site's content against itself. **Nothing is crawled and no
search engine is consulted**, so this page cannot tell you whether a page is indexed or how
it ranks. For that you need Search Console.

---

## Communication

### `Communication → Communication centre`

Everything said to a customer, with four kinds kept visibly apart:

| What you see | What it means |
| --- | --- |
| **accepted** | the mail server took the message and said it would deliver it — **not** proof it reached an inbox |
| **recorded only** | live sending is off; the message was written and recorded, and nothing left this installation |
| **refused** | the mail server rejected it; the reason category is shown |
| **logged by hand** | somebody wrote down a call, meeting or message that happened elsewhere |
| **link opened — nothing sent** | somebody opened WhatsApp or a dialler from the lead screen |

Nothing in this panel can tell you a message reached an inbox. Nothing claims to.

### Sending a message to one lead

On the lead's page, under **Communication**:

1. Choose a template and a language, and write the part that is specific to this person.
2. Press **Preview**. What you see is exactly what would be sent, built by the same code that
   builds the real message.
3. Press **Send** (or **Record**, while live sending is off).

Pressing the button twice sends once. The preview carries a key that covers the lead, the
template, the language and your text, and the same key cannot be used twice.

Limits: twenty messages per administrator per hour. If the limiter cannot be reached, nothing
is sent — a message is not worth guessing about.

### `Communication → Email templates`

Three templates ship with the release, all **inactive**. Activating one makes it available
when writing to a lead; it does **not** change the two automatic enquiry emails, which are
unchanged by this release.

A template is plain text with `{{placeholder}}` markers. The complete list of placeholders is
printed beside the editor, and anything else is refused when you save — if you write
`{{client_phone}}`, the save tells you so rather than quietly sending a sentence with a hole
in it.

There is no placeholder for a phone number, a budget, a deadline or an enquiry description.
A template is used for many people, and a field that appears in every message leaves the
system in every message. Put the specific part in `{{message}}`.

Every save keeps the previous wording, with who changed it and when.

### `Communication → Delivery diagnostics`

Whether mail is configured, and what happened to what was sent. It never shows a server
address, a user name or a password, and there is no "send a test email" button: a test would
be a real message to a real address.

### `Notifications`

Alerts addressed to you, or to your role. You will see one when an enquiry arrives, when a
lead is assigned to you, or when a message you sent is refused.

The list is what the database held when the page loaded. **Nothing updates while you watch**
and nothing runs on a timer, so there are no scheduled reminders — overdue follow-ups are on
the operations health report. Reload to see anything newer.

Marking something read affects only you.

---

## Administrators and permissions

### `Administration → Administrators`

Who can sign in, what role they hold, and which leads they can see.

* **Disable rather than delete.** A disabled account cannot sign in and its existing sessions
  stop working immediately, while the record of what that person did stays intact.
* **Changing somebody's role signs them out**, so they cannot keep their old authority until
  their session expires.
* **You cannot change your own role**, and you cannot remove the last owner. Both are
  refused by the database, not only by the screen.
* Creating an account means typing its first password. There is no emailed invitation and no
  reset link in this release, and no password is ever displayed back to you or stored in
  readable form.

**Lead scope** is separate from permissions and decides which records a permission applies
to: their own leads, their own plus unassigned, or all of them. Being assigned a lead does
not give anybody wider authority.

### `Administration → Roles and permissions`

Six roles ship with the release and every one except Owner is editable. The Owner role holds
everything and is not editable — that is what makes it the account that can always fix a
mistake.

Sensitive permissions are marked. The shipped preset is shown beside each role so you can see
what you have changed.

Hiding something from the sidebar is **not** a permission. The sidebar hides what you cannot
use as a convenience; the server refuses it regardless of how you reach it.

### `Security → Audit log`

Who did what, to which thing, when, and whether it worked. Entries **cannot be edited or
deleted** — the database refuses both.

What it does not contain: customer records, passwords, tokens, message bodies or attachments.
An entry says what happened; the thing it happened to stays where the access rules for it
apply.

### `Security → Security diagnostics`

Fourteen checks in five honest states: verified here, configured but not tested, missing,
production-only, and not observable at all. Nothing on it claims that production is healthy,
because nothing here can see production.
