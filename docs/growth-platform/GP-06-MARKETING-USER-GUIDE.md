# GP-06 — Marketing user guide

Written for the owner and any administrator who uses the Marketing section. It assumes no
analytics background and no knowledge of the code.

---

## 1. What the website now does, in one paragraph

Visitors are asked, once, whether they will allow measurement and advertising. Both start
switched **off**. If a visitor allows measurement, the website counts their pages and clicks
under a random identifier that carries no name or contact details. If they refuse, nothing is
counted and no identifier is created — they are simply not in the reports. Inquiries work
exactly the same either way: the campaign a lead arrived from is still recorded on the lead
itself, with no cookie involved. No advertising platform is connected to anything yet.

---

## 2. The Marketing menu

| Screen | What it answers |
| --- | --- |
| **Marketing Overview** | How many tracked visitors, sessions and leads in a period; and which figures this system does not measure. |
| **Acquisition** | Which sources, mediums and campaigns the tracked sessions came from, and how many leads each produced. |
| **Campaign Performance** | Lead counts per campaign (GP-05). |
| **Landing Pages** | Which pages visits started on, and how they converted. |
| **Conversion Funnel** | Stage totals from session to converted lead. |
| **Lead Attribution** | Per-lead campaign data, including leads from visitors who refused measurement. |
| **Campaign Link Generator** | Builds a tagged link so a visit from it can be attributed. |
| **Tracking Diagnostics** | Is collection working, what has been recorded, and what is switched on. |
| **Tracking Integrations** | The Meta and Google adapters. All off. |
| **Consent & Privacy** | What visitors are asked, how long their answer stands, how long records are kept. |

---

## 3. Reading the numbers honestly

Three things worth internalising before you make a decision from these screens.

**"Tracked" is not "all".** Every visitor figure covers only visitors who agreed to be counted.
If 100 people visit and 40 agree, the dashboard shows 40 sessions. It does not show 100, and it
does not estimate 100, because guessing at the other 60 would be making a number up.

**Leads are complete; sessions are not.** Lead counts come from the CRM and include everyone.
So a period can legitimately show more leads than you would expect from the session count. That
is why the funnel labels each stage with what it counts, and why no percentage is shown between
a session stage and a lead stage.

**The funnel is a set of totals, not a path.** A visitor who went straight to the form without
clicking anything appears in "started the form" and not in "clicked a call to action". A later
stage can therefore be larger than an earlier one.

---

## 4. Building a campaign link

1. Go to **Campaign Link Generator**.
2. Give it a label you will recognise in three months ("December thesis push — FB").
3. Set the destination to a path on this site, starting with `/` (for example `/services` or
   `/en/contact`).
4. Pick a preset, then check Source and Medium. Keep them lower case and spell them the same way
   every time — `facebook` and `Facebook` become two different rows in the report.
5. Save, then copy the finished link into the advert, post or email.

**A saved link is just text.** It does not create an advert, book a placement or spend money.
Never put a person's name, email, phone number or reference code in a campaign link: the link
is published wherever you paste it.

---

## 5. Changing what visitors are asked

**Consent & Privacy** lets you rewrite the banner wording and the three category explanations,
in both languages, and point "read the policy" at the right pages.

* Small wording fixes: just save. Visitors keep their existing decision.
* A **material** change to what you collect or who it goes to: publish a **new version**. That
  makes every existing decision stale, and visitors are asked again with a short note explaining
  why. Do not do this casually — it means asking everybody again.

Retention settings have safe limits built in; a value outside them is refused with an
explanation rather than saved.

There is deliberately no switch to turn the consent requirement off, no way to pre-tick a
category for visitors, and no field that accepts a tracking script.

---

## 6. Turning on an advertising integration

Short answer: **not from the admin panel, and not yet.**

The Tracking Integrations screen can set a destination to *disabled* or *test*. It cannot set one
live. Going live is a production step with its own checklist
(`GP-06-PRODUCTION-ACTIVATION-CHECKLIST.md`) because it means loading somebody else's script on
your website and sending them data about your visitors. That needs a deliberate decision, a
privacy review, and a real test against the platform — not a dropdown.

**Test mode is worth using first.** Setting a destination to *test* runs every check the real
thing would run — permission, credential, event mapping — and builds the exact request that would
be sent, then records that it deliberately sent nothing. Tracking Diagnostics shows the result.
So you can confirm that an inquiry would be reported as a *Lead* and not as a purchase, before
anyone's advertising account is involved.

Access tokens are never typed into this screen. They live in the server's environment
configuration, and the screen only reports whether the named variable exists.

The machinery behind the switch is finished and tested: the server can send a conversion and the
website can load a pixel. What has never happened is either of them reaching Meta or Google. That
is the step the checklist covers.

---

## 7. When something looks wrong

Open **Tracking Diagnostics**.

| What you see | What it means |
| --- | --- |
| "No events recorded yet" | Either nobody has allowed measurement, or collection is not reaching the server. Check that the consent policy shows a current version. |
| "No policy version is current" | Nothing optional runs at all. Publish a version on Consent & Privacy. |
| Events listed, visitor attached = no | A server-side event (a lead, a qualification, a conversion). Normal. |
| A destination shows "incomplete" | Its identifier or credential variable is missing. It is still off. |
| "Nothing has been queued for delivery" | Expected while every destination is disabled. |

The event list shows no visitor identifiers, no customer names and no reference codes, by
design. If you need to trace one specific lead, use the lead's own page in the CRM.

---

## 8. What a visitor can do, and what you should tell them

* Change their mind any time, from "Cookie preferences" in the footer.
* Turn everything optional off. That stops future collection immediately and deletes the
  measurement records tied to their browser.
* **Withdrawing is not the same as a deletion request.** Withdrawal stops collection and removes
  the measurement records; it does not delete their inquiry, and it cannot delete anything a
  third party might hold. If someone asks for their data to be deleted, that is a separate
  request handled by hand through the CRM.


---

## Where the GP-07 reports fit

`/admin/reports` answers the same kinds of question over an **explicit date range** with the
previous window of equal length beside it, where the marketing pages here use rolling periods
(7 / 30 / 90 days). The figures are computed by the same functions, so they do not disagree;
the definitions stay in `GP-06-MARKETING-ANALYTICS-METRIC-DICTIONARY.md` §10 and
`GP-07-BUSINESS-INTELLIGENCE-SPEC.md`.

Use the marketing pages for "how is it going right now", and the reports for "how did this
month compare with last month". **Neither shows spend, ROAS or revenue** — no financial data is
recorded anywhere in this system.
