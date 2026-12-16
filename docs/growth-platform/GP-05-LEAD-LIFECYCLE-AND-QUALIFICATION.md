# GP-05 — Lead Lifecycle and Qualification

**Defined in code at:** `src/lib/crm/lifecycle.ts` (stages, transitions, priority) and
`src/lib/crm/scoring.ts` (criteria, weights, bands).
These two files are the single source of truth. Every screen reads them; none of them holds
a stage name or a weight of its own.

---

## 1. The eleven stages

Seven are the approved forward workflow. Three are additional outcomes. One is a migration
artefact.

| # | Stage | Label shown | Kind | Reason required | On board | Meaning |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | `new` | New inquiry | open | — | yes | Arrived from the website. Nobody has acted on it yet. |
| 2 | `contacted` | Contacted | open | — | yes | You have reached out. It does **not** mean they have replied. |
| 3 | `qualifying` | Under qualification | open | — | yes | You are working out whether this is a fit, and on what terms. |
| 4 | `qualified` | Qualified | open | — | yes | A real opportunity: requirement, budget and timeline hold up. |
| 5 | `proposal` | Proposal / quotation | open | — | yes | You have given them a price and a scope. |
| 6 | `negotiation` | Negotiation | open | — | yes | Terms, price or scope are being settled. |
| 7 | `converted` | Converted / won | won | — | yes | They agreed to go ahead. |
| — | `on_hold` | On hold | paused | **yes** | yes | Genuine, but paused. Still in the pipeline. |
| — | `lost` | Lost | lost | **yes** | no | A real opportunity that did not come off. |
| — | `disqualified` | Disqualified | lost | **yes** | no | Not a real opportunity — spam, wrong fit, out of scope. |
| — | `closed_unspecified` | Closed — outcome not recorded | legacy | — | no | Pre-CRM inquiry marked "completed". Not selectable by hand. |

> **Converted records a business outcome, not a payment.** The stage means the customer
> agreed to go ahead. It creates no invoice, no revenue figure and no financial transaction,
> and this system has no accounting records at all. The stage's own `meaning` text says this
> in the stage editor.

### Stage groups used by the screens

* **Open** = `open` + `paused` kinds (`new` … `negotiation`, `on_hold`)
* **Active opportunities** = `qualified`, `proposal`, `negotiation`
* **Closed** = `converted`, `lost`, `disqualified`, `closed_unspecified`

---

## 2. Transition rules

`checkTransition(from, to, reason)` is the only gate, and every write path goes through it.

**What it allows.** Any direction. Real sales work is not a state machine: a lead goes quiet
at proposal and comes back six weeks later; a "qualified" lead turns out to have no budget;
a lost deal reopens. Forbidding a backwards move would only teach the owner to record
something untrue.

**What it enforces.**

1. The target stage must exist. (`"That is not a stage this system knows."`)
2. The target must not be the legacy bucket.
3. The lead must not already be there.
4. A stage marked `requiresReason` — On hold, Lost, Disqualified — needs at least three
   characters of reason. The reason is stored in `closed_reason` and repeated in the
   timeline.
5. Leaving a closed stage for an open one is a **reopening**: it is allowed, it clears
   `closed_at`, and it is recorded as a `reopened` activity rather than a plain
   `stage_changed` one.

**Where it is enforced.** In `changeStage` and `moveOnBoard` in
`src/app/admin/crm-actions.ts`. Both run `requireAdmin()` first, read the lead inside the
transaction, and write the stage, the projected `status`, the milestone timestamps and the
activity row in **one transaction**. A stage change and its history entry cannot come apart.

The pipeline board deliberately refuses the three reason-requiring stages from a card: there
is nowhere on a card to type a reason, so `moveOnBoard` redirects to the lead workspace
instead of recording a reasonless outcome.

### Timestamps a stage change sets

`stampsFor(stage)` decides which milestone columns to touch; the SQL writes each with
`COALESCE` so only the first occurrence counts.

| Column | Set when |
| --- | --- |
| `first_contacted_at` | stage is anything other than `new` |
| `qualified_at` | stage is `qualified`, `proposal`, `negotiation` or `converted` |
| `converted_at` | stage is `converted` |
| `closed_at` | stage kind is `won` or `lost` — cleared on reopening |

`first_contacted_at` is the *first* contact and `converted_at` is when the deal was won.
Overwriting either on a second pass through the same stage would make every duration
computed from them wrong.

---

## 3. Priority

`low` / `normal` / `high` / `urgent`, set by a person. The score suggests a priority
(`suggestedPriority()`) but **never writes one**: the owner's setting is never overwritten by
the model. `normal` renders as nothing at all, so a list of pills shows only the leads
somebody has actually flagged.

---

## 4. Qualification: the eight support areas

The brief lists eight. Seven are scored criteria; the eighth is the internal note.

| Support area | Where it lives |
| --- | --- |
| Requirement clarity | criterion `requirement_clarity` |
| Service suitability | criterion `service_fit` |
| Budget readiness | criterion `budget_readiness` |
| Expected timeline | criterion `timeline` |
| Decision readiness | criterion `decision_readiness` |
| Communication status | criterion `communication` |
| Project feasibility | criterion `feasibility` |
| Internal qualification notes | `inquiries.qualification_note` — free text, not scored |

The note is not scored because free text cannot be scored deterministically, and a model
that read it would be exactly the AI scoring the brief forbids.

---

## 5. The scoring model

Small, deterministic, documented, and published inside the product itself: the full table
below is rendered on `/admin/leads/qualification` so the owner never has to take a score on
trust.

### 5.1 Weights

| Criterion | Weight | Why that weight |
| --- | --- | --- |
| Requirement clarity | 20 | A requirement nobody can scope cannot be quoted, however keen the client is. |
| Service suitability | 20 | The single most decisive question. Work outside the practice should not be in the pipeline at all. |
| Budget readiness | 18 | Second most decisive. A good fit at an impossible price is not an opportunity. |
| Expected timeline | 12 | A deadline already past, or one we cannot meet, changes the answer regardless of everything else. |
| Decision readiness | 12 | A decision-maker shortens everything that follows; a researcher gathering options lengthens it. |
| Communication status | 10 | A lead that answers is worth more time than one that does not, but silence early means little. |
| Project feasibility | 8 | Capacity and ethics both live here: work we cannot do properly should not be won. |
| **Total** | **100** | |

Weights total 100 so a fully answered lead's score reads directly as "out of 100". **To
revise the model, change a number in `CRITERIA` and nothing else** — every score, band,
breakdown and queue follows, because no other file holds a weight.

### 5.2 Answers and points

Each answer carries a 0–1 multiplier against its criterion's weight.

| Criterion | Answer | Points |
| --- | --- | --- |
| Requirement clarity | Specific and scopeable / Broad but workable / Too vague to scope yet | 1 / 0.6 / 0.2 |
| Service suitability | Core service / Adjacent / Outside what we do | 1 / 0.55 / 0 |
| Budget readiness | Enough for the scope / Tight but negotiable / Not enough / They have not said | 1 / 0.55 / 0.1 / 0.35 |
| Expected timeline | Realistic / Urgent but feasible / Not achievable / No fixed deadline | 1 / 0.8 / 0.2 / 0.6 |
| Decision readiness | They decide / They influence / Still exploring | 1 / 0.6 / 0.3 |
| Communication status | Replying promptly / Replying slowly / Not reachable / Not contacted yet | 1 / 0.5 / 0.1 / 0.5 |
| Project feasibility | Comfortably / A stretch / Not feasible | 1 / 0.6 / 0 |

Note two deliberate choices: "They have not said" (budget) scores **0.35**, above "not
enough" but below "tight" — an undisclosed budget is uncertainty, not bad news. "Not
contacted yet" (communication) scores **0.5**, the same as "replying slowly" — silence
before you have called is not evidence against anyone.

### 5.3 The arithmetic

```
earned      = Σ round(points × weight)   over answered criteria only
denominator = Σ weight                   over answered criteria only
score       = round(earned / denominator × 100)   — or null when denominator = 0
```

**Missing is not negative.** An unanswered question is removed from the denominator rather
than scored zero. A lead with two good answers out of seven scores high and says "2 of 7
questions answered" beside it, instead of scoring 29% and looking like a bad lead when it is
really an unassessed one.

**Nothing assessed means no score.** `score()` returns `null`, the column is nullable, and
every badge renders "Not assessed" — never 0.

Each row's `earned` is rounded individually so the breakdown's numbers visibly add up to the
total. A breakdown whose rows do not sum to the score is worse than no breakdown.

### 5.4 What the model never looks at

No name, location, language, gender, age, ethnicity, religion, nationality, marital status,
disability, or anything that could stand in for one. Every criterion is about the work. A
unit test (`tests/unit/gp05-crm-core.test.ts`) asserts that the criteria text contains none
of those words, so the property is enforced, not just intended.

There is no machine learning, no prediction and no external model. The score is one
arithmetic step over seven form answers.

### 5.5 Bands

| Band | Range | Hint shown |
| --- | --- | --- |
| Low readiness | 0–39 | Needs more information before it is worth real time. |
| Developing opportunity | 40–69 | Worth working on; something is still missing. |
| High readiness | 70–100 | Ready to push towards a proposal. |

> **These are operational defaults, not validated conversion probabilities.** They say where
> to spend the next hour. This system has nowhere near the closed-deal history needed to
> claim a conversion likelihood, and calling a band a probability would be inventing a
> statistic. The qualification screen states this, and shows "Predicted win likelihood —
> not available" rather than leaving the question implied.

### 5.6 Override

An administrator may set any score 0–100 by hand. When they do:

* `score_source` becomes `'override'`;
* `score_override_note` **must** carry a reason — enforced by a database `CHECK`, not only
  by the form, because the reason is the entire audit value of an override;
* `qualified_by` and the qualification timestamp are recorded;
* the badge shows "Overridden" so no screen presents a hand-set number as the model's;
* a `qualification_updated` activity records it.

The score is **never accepted from the form** on an ordinary save: `saveQualification`
computes it from the answers server-side. Only the explicit override path takes a number.

### 5.7 What a score cannot do

**A score never rejects or disqualifies a lead.** Nothing in the codebase changes a stage,
an assignment or a priority because of a score. Disqualifying is a human action that
requires a typed reason.

---

## 6. Ownership

| Capability | State |
| --- | --- |
| Unassigned leads visible as a queue | Implemented — chip on the lead list, panel on the dashboard, filter `owner=none` |
| Assign / reassign / unassign | Implemented — `assignLead`, one transaction with its activity row |
| Assignment timestamp | Implemented — `assigned_at` |
| Assignment history | Implemented — `assigned` / `unassigned` activities, with the actor and the target recorded |
| "Assigned to me" | Implemented — filter and toggle on the lead list and follow-ups |
| Separate identity system | **Not created.** Owners are rows in the existing `admins` table, behind the existing `requireAdmin()` session. |

> **Assignment does not create record-level access isolation.** Every signed-in
> administrator can read and edit every lead regardless of `assigned_to`. The lead
> workspace's Owner panel says so on the screen, so nobody mistakes responsibility for
> permission.
>
> **RBAC handoff.** Per-role and per-record authorization is GP-17's scope. It will need:
> a role column on `admins`; a policy layer in front of `requireAdmin()`; per-action checks
> in `crm-actions.ts` (which is already the single write surface, so the checks have one
> place to go); and a decision about what a restricted administrator sees on the board and
> in the metrics. Nothing in GP-05 blocks that work, and nothing in GP-05 claims it is done.

---

## 7. Follow-up tasks

| Capability | State |
| --- | --- |
| Persistent tasks with title, due date, channel, priority, note, owner | Implemented |
| Views: overdue, today, this week, all pending, completed | Implemented (`/admin/leads/follow-ups`) |
| Mine / everyone toggle | Implemented |
| Real dashboard counts | Implemented — counted from `lead_tasks`, not estimated |
| Complete and schedule the next in one step | Implemented |
| Reschedule, cancel | Implemented, each with its own activity type |
| `next_follow_up_at` on the lead | Implemented — tracks the earliest pending task |

**Timezone.** Every due-date calculation is done in SQL in `Asia/Dhaka`
(`BUSINESS_TZ`), including the dashboard badge, "due today" and the overdue test. Nothing
depends on the browser's timezone. A task due at 1am Dhaka time counts on the Dhaka day.

**Reminder boundary.** In-app indicators only. Nothing is emailed, texted or messaged on a
schedule, because this website has no background job runner. The follow-ups screen states
this in plain words rather than letting the owner assume otherwise. Building a job runner was
explicitly out of scope for GP-05.

---

## 8. Activity timeline

Recorded event types, and who writes them:

| Type | Written by | `is_system` |
| --- | --- | --- |
| `inquiry_received` | the capture endpoint (and the 0004 backfill) | yes |
| `stage_changed`, `reopened`, `converted`, `closed` | `changeStage` / `moveOnBoard` | yes |
| `assigned`, `unassigned` | `assignLead` | yes |
| `priority_changed` | `setPriority` | yes |
| `qualification_updated` | `saveQualification` / `overrideScore` | yes |
| `task_created`, `task_rescheduled`, `task_completed`, `task_cancelled` | the task actions | yes |
| `notification` | the notification layer | yes |
| `note_added` | `addNote` | **no** |
| `contact_attempt`, `customer_response` | `recordContact` | **no** |
| `quotation_discussed` | `recordQuotation` | **no** |

Each row carries the type, the actor (admin id plus a text label that survives the account's
deletion), the timestamp, a note, and small structured `detail`.

* **System events are server-generated.** No form posts an event type; the action decides it.
* **Integrity.** The application never updates or deletes an activity row. Consistency with
  the state change is guaranteed by the shared transaction, not by ordering.
* **Manual records are visibly manual.** `is_system = false` renders as
  "· recorded by hand" in the timeline, because *opening WhatsApp or an email client is not
  evidence that a message was sent*. `recordContact` only advances the stage when the lead is
  still at `new`, and never marks a lead Contacted merely because a link was clicked.
* **No credentials, no email bodies, no unnecessary personal data** are stored in `detail`.

---

## Assessment completeness (added by GP-06 §04.A hardening)

The score removes unanswered questions from its denominator, because missing is not negative.
That is arithmetically right and, on its own, misleading: one good answer out of seven scores
100. So every score now carries a separate, independently calculated **completeness** measure.

`Completeness`, from `src/lib/crm/scoring.ts`:

| Field | Meaning |
| --- | --- |
| `answered` / `total` | Criteria assessed, out of seven. |
| `weightAnswered` / `weightTotal` | Weight assessed, out of 100. |
| `percent` | The share of the model's weight that has been assessed. |
| `state` | Unassessed, partial, or fully assessed. |
| `label` | One line for a reader, e.g. "2 of 7 questions · 38% of the assessment". |
| `caution` | Set only when a high score rests on little evidence (`EVIDENCE_CAUTION`: a score of 70+ from under half the assessment). |

### What it deliberately is not

* **Not a confidence interval and not a validated probability.** It is the arithmetic fact that
  a high number came from a small part of the questions. The bands remain operational
  ("where to spend the next hour"), not conversion likelihoods — this system has nowhere near
  the closed-deal history needed to claim one.
* **Not an actor.** It changes no lifecycle stage, no priority and no qualification status.
  The caution is advisory text beside the number.
* **Not stored.** It is derived on every read. The two thresholds behind the caution are
  exported constants, so the screens, the tests and this document read the same values.

### Manual overrides

A manual score override stays visually and structurally distinguishable from a calculated
score, and **an override does not raise completeness**: overriding the number does not assess a
criterion, so the "2 of 7 questions" line is unaffected by it. A reader therefore cannot be
shown a confident-looking overridden score with no indication of how little was assessed.

### Tests

`tests/unit/gp05-crm-core.test.ts` (42 tests, up from 33) covers the completeness arithmetic,
the unassessed and partial states, the caution thresholds, the independence of overrides, and
specifically a lead with **only one positively assessed criterion** — the case that produces a
score of 100 from 20% of the assessment.
