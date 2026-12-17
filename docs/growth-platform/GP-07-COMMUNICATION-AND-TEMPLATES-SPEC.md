# GP-07 — Communication, templates and notifications

**Batch:** GP-07, Campaign Ready Release v1.0, Batch 7. **Module:** GP-16.
**Date:** 2026-12-17. **Local development only.**
**No real customer communication was sent at any point during this batch.**

---

## 1. The four things this module keeps apart

A communication centre that collapses these into one "messages sent" figure is lying. The
schema keeps them apart, not only the interface:

| `kind` | What it is | `delivery_status` |
| --- | --- | --- |
| `manual_log` | somebody writing down that they phoned a client | always `not_applicable` |
| `email` | this system handing a message to a mail transport | `accepted`, `failed`, `no_recipient`, `not_configured`, `suppressed`, `pending` |
| `contact_link` | an administrator opening a WhatsApp, phone or mail link | always `not_applicable` |
| *(separate table)* `lead_notifications` | the two **automatic** enquiry emails from GP-04 | `sent`, `failed`, `not_configured`, `no_recipient` |

Two CHECK constraints in migration 0009 make the first and third structural: a row whose
`kind` is `manual_log` or `contact_link` may not carry any delivery status other than
`not_applicable`. The database refuses to call an opened WhatsApp link a delivered message.

### There is no `delivered` status

Not in `lead_communications`, not in `lead_notifications`, nowhere. `accepted` means an SMTP
server took the message and said it would deliver it; that is the last event this system can
observe. A column that cannot be filled honestly should not exist. Attempting to insert
`'delivered'` fails — asserted in `tests/integration/gp07-communication.test.ts`.

### Clicking a contact link sends nothing

The lead screen's Email and WhatsApp buttons open another application. The panel says so,
and the optional "Note whatsapp link" action records only that the link was opened — by
whom, when, and to which number. Whether a message was then written and sent happened
somewhere this system cannot see.

---

## 2. Templates

`email_templates`, with `email_template_revisions` for history. Three ship with the release —
follow-up, consultation confirmation, general reply — **all inactive**. An inactive template
changes nothing: the existing hard-coded inquiry acknowledgement and internal notification in
`src/lib/mail.ts` keep running exactly as before until an owner activates a template
deliberately.

### Why there is no template engine

A template engine evaluates expressions. Anything that evaluates expressions, given an
editable template and an administrator who can edit it, is a way to run code on the server
from a text box in the admin panel. The renderer in `src/lib/comms/template.ts` does one
thing: it replaces `{{name}}` with a value from a fixed registry. There is no `{{#if}}`, no
property path, no function call and no filter — none of those can be added without adding a
parser, and the parser is the thing being avoided.

There is **no HTML column**. A template is plain text; the HTML part of the message is built
from the escaped text, so the two parts of a message can never say different things.

### The approved placeholder registry

`lead_name`, `ref_code`, `service_title`, `message`, `sender_name`, `business_name`.

That is the complete list. A placeholder the registry does not define is an **error, not an
empty string**: saving is refused, the preview marks it in red, and the send path refuses to
send. An owner who writes `{{client_phone}}` has made a mistake worth telling them about, and
silently rendering nothing would send a customer a sentence with a hole in it.

There is deliberately **no placeholder** for a phone number, a budget, a deadline or an
enquiry description. A template is written once and used for many people, and a field that
appears in every message leaves the system in every message. `message` is where the specific,
human part of a reply goes.

### Escaping and header injection

* **Subject**: CR, LF, U+2028 and U+2029 are stripped from the subject and from every value
  substituted into it. A newline in a header ends it and starts another, which is how an
  injected `Bcc:` gets added.
* **Text part**: substituted as typed, with C0/C1 control characters removed. Text is text.
* **HTML part**: every substituted value *and* the template's own text are HTML-escaped, so a
  customer whose name contains `<` cannot inject markup into a message about themselves, and
  a template cannot carry a `<script>` even if somebody pasted one in. A body containing a
  `script`, `iframe`, `object`, `embed`, `style`, `link` or `meta` tag is refused on save.
* **Recipient**: `sanitizeHeaderValue`, then a strict address test that rejects commas,
  semicolons, angle brackets and whitespace — the characters that would turn one recipient
  into several.
* **No images, no links, no tracking pixel** in the generated HTML. A link composed in an
  admin text box is a link nobody reviewed, and a pixel tracks a person who never consented
  to it.

All of the above is covered by `tests/unit/comms-template.test.ts` (14 tests).

---

## 3. Sending

`sendLeadEmail` in `src/lib/comms/send.ts`. One administrator, one lead, one message, one
confirmation. There is no recipient list, no segment, no schedule and no queue, and nothing
in the file can be pointed at more than one address.

### Transports

```
live sending = SMTP configured  AND  COMMS_LIVE_SEND = 'true'
```

Both are required. SMTP alone is not enough: a development machine holding production SMTP
credentials would otherwise start emailing customers the moment somebody clicked send while
testing. **`COMMS_LIVE_SEND` is not set in this batch**, so every send uses the `mock`
transport: the message is rendered, validated, recorded against the lead and handed to
nothing. The transport is named on the row, in the history, in the confirmation message and
on the diagnostics screen.

### Two steps, and at-most-once

The compose form posts a **preview**. The preview carries an **idempotency key** — a SHA-256
digest of the lead, template, language and message text. Sending posts that key back. The
same key twice is the same send, and the unique partial index on `idempotency_key` is the
real guard: a double-submitted form sends once. A suppressed or unsent attempt (no address,
refused template) keeps **no** key, so an administrator can fix the problem and retry the
same message.

### Rate limit

Scope `comms_send`: 20 messages per administrator per hour, **fail-closed**. If the limiter
cannot be reached, nothing is sent. A send is not worth guessing about. See
`GP-07-SECURITY-HARDENING.md` §3.

### Permissions and reach

`comms.send` is a sensitive permission. Every action also calls `canReachLead`, so an
operator restricted to their own leads cannot email somebody else's customer. `comms.log`
covers manual logs and contact-link notes; `comms.templates` covers editing templates;
`comms.view` covers reading the history, filtered by the same lead scope.

### What is recorded, and what is not

The communication row holds the rendered subject and body — the words the administrator
approved. The **audit entry** holds the template key, the reference, the transport and the
outcome, and **no message body**: duplicating correspondence into the audit log would put it
outside the lead-scope rules that govern it.

---

## 4. Notifications

`admin_notifications` with per-administrator read state in `admin_notification_reads`.

### Addressing

A notification is addressed either to **one administrator** (`recipient_admin_id`) or to
**whoever holds a permission** (`required_permission`). The read query enforces both: a
personal notification only for its recipient, a role notification only for administrators
whose role actually carries the named permission. There is no "all administrators" fan-out —
that is how a CRM operator ends up reading a security alert.

Read state is per administrator and in its own table, so one person reading a role
notification does not mark it read for everyone else. `markRead` repeats the audience clause,
because marking something read is a write and must not be reachable for a notification the
caller was never allowed to see.

### Producers in this release

| Kind | Written by | Audience |
| --- | --- | --- |
| `lead_created` | the public inquiry route | permission `leads.view` |
| `lead_assigned` | `assignLead` | the new assignee, personally |
| `communication_failed` | `sendMessage`, on a transport failure | permission `comms.view` |

A notification carries the reference and nothing else about the enquiry: no name, no address,
no phone number and no requirement text. `tests/integration/inquiry-route.test.ts` asserts
that directly.

### Not real-time, not scheduled

There is no socket, no server-sent events and no polling loop: the list is what the database
held when the page was rendered, and the screen says so. Nothing in this release wakes up on
a timer, so there are **no scheduled reminders**; overdue follow-ups are on the operations
health report, which is computed when it is opened.

`dedupe_key` makes a notification at-most-once where that matters — one alert per enquiry,
one per lead-and-assignee pair.

---

## 5. Delivery diagnostics

`/admin/communication/diagnostics`, from `src/lib/comms/diagnostics.ts`.

**No credential, host name or user name appears anywhere on it.** Every check answers "is
this configured" with a yes or a no. An administrator who needs to know *which* server is
configured can read the deployment's environment; an admin panel that prints it has turned a
settings screen into a credential-disclosure route.

**No live SMTP test.** There is no "send a test email" button and no handshake, because
opening a connection to a mail server is an outbound request to a third party and this batch
authorises none. The checks read configuration and this system's own delivery records.

States used: `verified` (checked here), `configured` (a setting is present, not tested),
`missing`, `production only`, `not observable`. Inbox delivery is permanently in the last
category, with the reason stated.

---

## 6. Verification

| Evidence | Result |
| --- | --- |
| `tests/unit/comms-template.test.ts` | 14/14 |
| `tests/integration/gp07-communication.test.ts` (disposable namespace, two synthetic administrators) | 15/15 |
| `tests/integration/inquiry-route.test.ts` (alert content and audience) | 10/10 |
| Route probe on dev :3000 | `/admin/communication`, `/communication/templates`, `/communication/templates/follow_up`, `/communication/diagnostics`, `/admin/notifications`: anonymous 307, authenticated 200 |

No message was transmitted to any address. No mail server was contacted. The synthetic
administrators and the synthetic lead existed only inside a `zz_e2e_*` namespace, which was
dropped afterwards.
