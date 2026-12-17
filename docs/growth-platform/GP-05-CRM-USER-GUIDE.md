# GP-05 — CRM User Guide

For the person who runs Research & Beyond. No technical knowledge assumed.

Everything here lives inside the admin panel, under **Customers** and **Marketing** in the
left-hand navigation. Day and Night mode both work, and every screen works on a phone.

---

## 1. What changed

Before, the website collected an inquiry, emailed you and gave the visitor a reference code.
After that, there was one "status" box with three options and one notes field.

Now every inquiry is a **lead** that you can work: who it is, what they asked for, where they
came from, how promising it looks, who is handling it, what was said, what to do next, and
how it ended.

**It is the same record.** Nothing was copied anywhere, nothing was lost, and every reference
code, attachment and note you already had is still there. The old `/admin/inquiries` address
still works — it now forwards to the new Leads screen, and an old link to one inquiry forwards
to that same lead.

---

## 2. The five screens

| Screen | Where | What it is for |
| --- | --- | --- |
| **Leads** | Customers → Leads | The full list. Search, filter, sort. Your main working screen. |
| **Pipeline** | Customers → Pipeline | The same leads as columns by stage. Good for seeing shape at a glance. |
| **Qualification** | Customers → Qualification | Leads that still need assessing, plus the scoring model written out in full. |
| **Follow-ups** | Customers → Follow-ups | Everything you have promised to do, by when. |
| **Lead Attribution** / **Campaign Performance** | Marketing | Where leads came from, and how each campaign did. |

The number badges in the navigation are real counts: new leads waiting, and follow-ups due
today or overdue.

---

## 3. Working a lead, start to finish

### 3.1 It arrives

A visitor fills in the form. You get an email (if SMTP is configured — see §8), they get an
acknowledgement with their reference code, and the lead appears at stage **New inquiry** with
nobody assigned.

### 3.2 Open it

Click it from the Leads list. The workspace shows, in order:

* **Customer** — name, email, phone, company. Their own words are quoted in
  "In their words", so you read what they actually wrote, not a summary.
* **What they asked for** — which of the eight requests they used, which service, product,
  project or case study they were looking at, their budget and timeline if they gave them.
* **Qualification** — the seven questions, the score, and the breakdown.
* **Follow-ups** — what you have promised to do.
* **Attached files** — if they sent any (customer uploads are currently switched off, so this
  will only hold files from before that).
* **History** — everything that has happened, oldest change at the top of each day.

Down the right-hand side: stage, owner, priority, "record what happened", notes, where the
lead came from, notification status, and delete.

### 3.3 Give it an owner

**Owner → Assign.** This records who is responsible and when.

> It does **not** restrict anyone. Every administrator can still see and edit every lead.
> The panel says this on the screen. Per-person access control is planned for a later batch.

### 3.4 Move it along

**Pipeline stage → choose a stage → Save.** The seven ordinary stages are:

1. **New inquiry** — nobody has acted on it yet.
2. **Contacted** — you have reached out. It does *not* mean they replied.
3. **Under qualification** — you are working out whether this is a fit.
4. **Qualified** — a real opportunity; requirement, budget and timeline hold up.
5. **Proposal / quotation** — you have given them a price and a scope.
6. **Negotiation** — terms are being settled.
7. **Converted / won** — they agreed to go ahead.

And three outcomes: **On hold**, **Lost**, **Disqualified**. Those three ask you to say why
in a sentence, and will not save without it — the reason is the whole point of recording the
outcome.

You can move in any direction, including backwards, and you can reopen a closed lead. Real
work is not a straight line, and a system that forced one would only make you record
something untrue. A reopening is labelled as such in the history.

> **"Converted" records that they agreed to go ahead.** It does not record a payment, and
> this system has no invoices, no revenue and no accounts. Marking a lead Converted creates
> nothing financial.

### 3.5 Record what happened

Under **Record what happened** you can log a contact attempt, a reply from the customer, or
a quotation discussion. Each becomes a line in the history marked **"recorded by hand"**,
so there is never any doubt about which entries are the system's and which are yours.

> The Email and WhatsApp buttons open your email client or WhatsApp. **Opening them records
> nothing** — the lead is not marked Contacted because you clicked. That is deliberate: the
> system cannot know whether you actually sent anything. If you did, log it.

### 3.6 Assess it

See §4.

### 3.7 Decide the next step

Under **Follow-ups**, add a task: what to do, by when, by which channel. When you have done
it, **Complete and schedule next** marks it done and opens the next one in the same step, so
a lead never silently falls off the end of your list.

The lead shows its next follow-up date, and the navigation badge counts everything due today
or overdue.

> **Nothing is sent on a schedule.** No reminder email, SMS or WhatsApp message is sent by
> this system — there is no background service to send them. Follow-ups are indicators inside
> the panel. Dates are counted in Bangladesh time (Asia/Dhaka), not your browser's.

### 3.8 Close it

Set the final stage. Converted, Lost or Disqualified — with a reason for the last two.

---

## 4. The qualification score

Seven questions. You answer the ones you can; the score is worked out from your answers and
shown with a full breakdown of how it got there.

| Question | Weight |
| --- | --- |
| How clearly have they described what they actually need? | 20 |
| Is this work Research & Beyond actually does? | 20 |
| Does their budget match the work they are asking for? | 18 |
| When do they need it? | 12 |
| Are we talking to someone who can decide? | 12 |
| How has contact gone so far? | 10 |
| Can we deliver this well, with what we have? | 8 |

Plus an eighth box — **internal qualification notes** — which is yours to write freely and is
not scored.

**Three things worth knowing:**

1. **A question you have not answered is not held against the lead.** It is left out of the
   sum entirely. A lead with two good answers scores high and says "2 of 7 questions
   answered" beside it, rather than looking like a bad lead when it is really an
   unassessed one.
2. **No answers at all means no score** — it says "Not assessed", never 0. A score of 0 is a
   real judgement; no score is not.
3. **The score never does anything on its own.** It does not change a stage, reject a lead,
   disqualify anyone or overwrite the priority you set. It puts a queue in a sensible order.
   That is all.

**Bands:** 0–39 Low readiness · 40–69 Developing opportunity · 70–100 High readiness.

> These say where to spend the next hour. They are **not** chances of winning. The system has
> nowhere near enough closed deals to claim a probability, and the Qualification screen says
> so rather than leaving you to assume otherwise.

**If you disagree with the score,** open "Override this score" on the lead, set your own
number, and say why. The reason is required. The lead will then show "Overridden", so nobody
later mistakes your number for the model's.

The complete model — every question, weight and reason — is printed on the Qualification
screen. You never have to take a score on trust, and it can be changed: ask for a weight to
be adjusted and every score, band and queue follows.

---

## 5. The pipeline board

Columns by stage, a limited number of cards per column, with the true total on each ("12 of
47"). It deliberately does not load every lead into your browser.

To move a lead, pick a stage on its card and press **Move**. There is no drag-and-drop: it
would be unusable on a phone and impossible with a keyboard, and the dropdown works
everywhere. On hold, Lost and Disqualified are not offered on a card, because there is
nowhere to type the reason — pick those in the lead itself.

---

## 6. Finding leads

The Leads list filters on: stage, stage group (All / Open / Active opportunities / Closed),
owner (including "nobody"), priority, source, campaign, what they were interested in,
qualification state, follow-up state, and a date range. Plus free-text search and sort.

All of this happens on the server, a page at a time, so the list stays fast however many
leads there are.

---

## 7. Where leads come from

**Marketing → Lead Attribution** shows how many of your leads have a recorded source, and
what kind of evidence that source rests on:

| | |
| --- | --- |
| **Campaign link** | They arrived on a link carrying campaign parameters. |
| **Referring site** | No campaign parameters, but their browser said which site they came from. |
| **Opened directly** | Neither — typed, bookmarked, or from an app that sends no referrer. |
| **Entered by an administrator** | You recorded it afterwards. Not observed by the website. |
| **Not captured** | Arrived before the website recorded this. **Not** known to be direct traffic. |

That last distinction matters: every inquiry from before this batch shows "Not captured", not
"Direct". The website is not going to tell you a campaign worked when it simply was not
measuring.

**Marketing → Campaign Performance** shows, per campaign, how many leads it brought, how many
reached Qualified and how many converted, over a period you choose.

**What it will never show you:** visitor counts, click counts, impressions, ad spend, cost per
lead, or return on ad spend. This website has no connection to any advertising account and no
financial records, so those figures do not exist here. The screen lists them as "Not available
from this website" rather than showing an empty column that looks like a zero.

To make a campaign measurable, put the standard parameters on your ad's link, e.g.
`https://researchandbeyond.com/en?utm_source=facebook&utm_medium=cpc&utm_campaign=jan-launch`.
The site carries those through every page, through a language switch, and into the form.

---

## 8. Emails

Two emails go out when an inquiry arrives: one to you, one acknowledging to the customer.
The lead's **Notifications** panel records what happened to each.

| What it says | What it means |
| --- | --- |
| Accepted by the mail server | The mail server took the message. |
| Delivery attempt failed | It did not. The category (authentication, connection, timeout, rejected recipient) tells you what to look at. |
| Not sent — SMTP is not configured | No mail server is set up. |
| Not sent — no recipient address configured | No address to send to. |

> **"Accepted by the mail server" is not "arrived in their inbox."** That is the last thing
> this system can observe — there is no bounce handling, no delivery receipt and no read
> tracking, so it never claims delivery.

**The lead is always saved, even if email fails.** That guarantee predates this batch and is
unchanged. Retrying updates the existing record rather than adding a second line.

---

## 9. Deleting a lead

**Delete** on the lead workspace removes the lead and everything attached to it: its history,
its follow-ups, its attribution row, its notification records and its files. It cannot be
undone.

There is no bulk delete and no export, deliberately.

---

## 10. Things this release does not do

So you are not waiting for them:

* No automatic reminders by email, SMS or WhatsApp.
* No advertising platform connection — no Meta, no Google, no pixel, no tag.
* No visitor or anonymous traffic tracking.
* No quotation document generation, invoicing, payments or accounting.
* ~~No per-person access restrictions~~ — **changed by GP-07.4.** What an administrator sees
  and can do now depends on their role, and a CRM Operator sees only the leads assigned to them
  plus unassigned ones. See `GP-07-IDENTITY-ROLES-AND-PERMISSIONS.md`.
* No AI or predictive lead scoring.
* Customer file uploads remain switched off.


---

## Replying to a lead (GP-07.3)

The lead page now carries a communication panel, below the details and above the timeline.

1. Choose a template and a language. Templates are managed at
   `/admin/communication/templates`; each is plain text with a fixed set of placeholders.
2. **Preview** renders the message with this lead's values filled in. Nothing is sent.
3. **Send** dispatches it and writes a row in that lead's communication history, plus an
   activity on the timeline.

What the history tells you, and what it does not:

* `sent` means **our mail server accepted the message**. It is not a delivery confirmation.
  There is no "delivered" state anywhere in this system, because nothing can observe one.
* `failed` records what the mail server said, so a failure is visible rather than silent.
* `mock` means nothing left this machine. Until `COMMS_LIVE_SEND` is `true` and SMTP works,
  every send is a mock send and the panel says so on the button.
* A WhatsApp or phone link is logged as an **opened link**, never as a message. Clicking it
  opens the app on your side; it does not send anything.

Sending is limited to 20 messages an hour per administrator, and sending the same template to
the same lead twice in the same language is refused rather than duplicated.

Lead assignment also raises a notification for the person assigned, visible at
`/admin/notifications`. Nothing in this system runs on a timer, so there are still no
scheduled follow-up reminders.
