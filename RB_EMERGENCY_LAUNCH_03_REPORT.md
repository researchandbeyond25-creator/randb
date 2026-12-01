# Research & Beyond emergency launch 03

Workspace verified at `D:/office/research-and-beyond/v2/research-and-beyond`. No deployment took place, because every remaining step needs a credential or a control panel that only the owner holds. All work that could be completed locally is complete and verified.

## A. Business configuration completed

- The approved identity, contact and response-time values are stored in the CMS `settings` table and render on the live local build. The `settings` table was empty before this assignment; it now holds 13 approved rows.
- The `settings` table is key and value, so the fields with no existing setting — company name in both languages, tagline, business address and business hours — were added as new setting keys with no schema change. They appear in a new "Business identity" group on the Settings page, which is generated from the field list, so no admin page needed editing.
- Applied: company name `Research & Beyond` and `রিসার্চ অ্যান্ড বেয়ন্ড`, the English tagline, business email, phone, WhatsApp, address `Dhanmondi, Dhaka, Bangladesh`, business hours `24/7`, both response-time strings, Facebook and LinkedIn, and `publish_contacts = yes`.
- `publish_contacts` was set to `yes` only after the supplied destinations passed the site's own validation rules and both social URLs returned HTTP 200. Telegram and YouTube are left empty and stay hidden. `publish_testimonials` and `publish_stats` remain unset, so the four sample testimonials and the 150+/5+/20+ figures stay hidden. The existing four-service catalog, its pricing and the six FAQs were not touched.
- No Bangla tagline was supplied, so the Bangla page keeps its existing description rather than an invented translation. No prices, qualifications, guarantees or achievements were added.
- The owner-approved spelling `Research & Beyond` and `বেয়ন্ড` replaced the previous `Research and Beyond` and `বিয়ন্ড` across page titles, the email template and the footer.
- `scripts/apply-business-settings.mjs` holds these approved values, validates them before writing, is idempotent and supports `--dry-run`. The same command applies the identical configuration to production once the database exists, so the two environments cannot drift.

## B. Local and cloud admin provisioning and actual login verification

- **Local: verified.** Real browser login as the existing admin succeeded, followed by authenticated reads of the dashboard, inquiries, services, FAQs, testimonials and settings. 17 of 17 checks passed, including the session cookie being `HttpOnly`, the approved values being present in the CMS settings form, a submitted inquiry being visible in the CMS, and a signed-out browser being redirected to the login page.
- The existing hashing implementation is scrypt (`N=16384, r=8, p=1`, 64-byte key, random 16-byte salt) and sessions are bound to the current password hash, so changing a password invalidates that account's existing cookies automatically. No new role or RBAC work was done.
- **Cloud: not started.** It needs the production database, which is blocked.
- `scripts/create-admin.mjs` gained a `--prompt` mode so the owner can type the name, email and password into a hidden terminal prompt with confirmation. The password never reaches a chat message, a file, a shell argument or the screen. Minimum length was raised from 8 to 12 characters and the email format is now checked. The script still upserts on email, so no duplicate account can be created, and it now states when existing sessions have been invalidated.

## C. Aiven database migration, permissions, TLS and backup verification

- **Migration: not started.** No Aiven host, credentials or CA certificate were available, so nothing was connected to, inspected, created or overwritten. No cloud data was touched.
- **Local version corrected.** The local server is PostgreSQL **18.6**, not 17 as previously recorded. The installed client tools are 18.6, which are compatible with the Aiven 18.7 target.
- **Backups: complete and proven.** Two backups were taken outside the repository and outside any public directory, one before any write and one after the configuration was applied. Each was dumped in custom, plain and schema-only form, listed with `pg_restore --list`, and recorded with SHA-256 checksums.
- **Recoverability: verified, not assumed.** Both dumps were restored with `pg_restore --exit-on-error` into a throwaway local database, which then reported the expected record counts, 71 constraints, 12 indexes, 6 sequences and an intact scrypt admin hash. The verification database was dropped afterwards. The live local database was never deleted or reset and is not exposed beyond loopback.
- **TLS hardened, and a real defect fixed.** `pg` merges values parsed from the connection string *over* the explicit client configuration (`node_modules/pg/lib/connection-parameters.js`), and `pg-connection-string` turns `sslmode=require` into `rejectUnauthorized: false`. Aiven hands out a URI ending in `?sslmode=require`, so pasting it unchanged would have silently disabled certificate verification. The application now strips every `ssl*` parameter from `DATABASE_URL` and applies its own verified settings, which keeps `rejectUnauthorized: true` and leaves hostname checking to the default `checkServerIdentity`. Three maintenance scripts had `rejectUnauthorized: false` hardcoded; all three now share one verified configuration in `scripts/pg-config.mjs`. The Aiven CA can be supplied through `DATABASE_CA_CERT`, `DATABASE_CA_CERT_FILE` or `NODE_EXTRA_CA_CERTS`; the first two are preferred because the CA is then trusted for the database connection only. Three new tests lock this behaviour in.
- **Connection pool sized for the plan.** The pool went from 10 to a maximum of 5 connections with a 30-second idle timeout and the existing 5-second connection timeout, which leaves room inside Aiven's 15-connection limit for a second instance plus administrative sessions. One shared pool is still reused across requests and transaction clients are still released in a `finally` block. No ORM, cache or extra infrastructure was introduced.

## D. GitHub repository and production commit status

- **Not done, and awaiting authorization.** The branch `main` still has no commits and nothing was staged, committed, pushed or given a remote.
- The GitHub CLI (`gh`) is **not installed** on this machine, so a private repository cannot be created from here even with permission.
- Preparation is finished. `.gitignore` was reviewed and confirmed to exclude real environment files, database dumps and backups, private attachment storage, keys and certificates, `node_modules`, build output and test artifacts; `.qodo/` was added as local tool state. A secret scan over all 139 files that git would actually track found no credentials. Its only four hits are synthetic fixtures in the test file written this session (`u:p@db.example.net`, a dummy certificate body).
- One decision is left to the owner: about 247 KB of superseded internal analysis documents (`RB_PROJECT_COMPREHENSIVE_AUDIT_REPORT.md` and the three `RB_PHASE_04_COMPREHENSIVE_GAP_ANALYSIS_REPORT*.md` versions) would be committed as-is. They were deliberately left in place rather than excluded without being asked.

## E. Hostinger deployment and live domain status

- **Not deployed.** No Hostinger access was available, so no environment variables were set, no build was triggered and the domain was not configured. `researchandbeyondbd.com`, its `www` variant, HTTPS, redirects, caching rules and DNS are all untouched and unverified.
- A filled production environment template was generated outside the repository, including a freshly generated 48-byte production session secret that is kept separate from the local value and is not reproduced in this report.
- The application stays a server-rendered Next.js app. Build and start commands are unchanged, the existing lockfile is untouched, and no dependency was upgraded.
- **Risk worth planning for:** the production build used three parallel workers and roughly 35 seconds of compilation here. On one core with 2 GB of RAM it may run out of memory. If it does, the fix is to build with fewer workers or to build outside the plan rather than to change the application.

## F. SMTP and actual inquiry verification

- **Inquiry persistence: verified locally, end to end.** A clearly-marked synthetic inquiry was submitted to the running production server, accepted with reference `RB-2612-0001`, written to PostgreSQL with the correct service snapshot and language, and was visible in the authenticated CMS. It was then deleted by reference code and marker text so it cannot reach production. No real customer data existed or was affected; `inquiries` and `inquiry_files` are both back to zero rows.
- **SMTP: not verified, and this is a launch blocker.** No SMTP credentials were supplied, so nothing was configured and no message was sent to anyone. In production `sendMail` throws when `SMTP_HOST` is empty, and the inquiry route catches it — which means a lead would be saved but **nobody would be notified**. For Facebook ad traffic that is the most important gap to close.
- No delivery is being claimed on the strength of the existing mocked tests.

## G. Typecheck, tests and build results

All run on Node.js 22.23.4, the version the hosting plan will use.

| Check | Result |
| --- | --- |
| Application typecheck | PASS |
| Test typecheck | PASS |
| Automated tests | PASS — 21 of 21 across 6 files (17 before, plus 4 added) |
| Production build | PASS — exit 0, with the three previously documented upload filesystem-tracing warnings |
| Local production server | Both homepages, four policy routes, robots and sitemap returned 200; `/admin`, `/admin/settings` and `/admin/inquiries` returned 307 to the login page; the private file endpoint returned 401 |

Two measurement notes. `npm test` fails with "No test suite found" when started from Git Bash, because the lowercase `d:/` drive letter makes Vitest load two copies of itself; run it from PowerShell. PowerShell's default `node` on this machine is 24.15.0 while the project's fnm-managed version is 22.23.4, so the figures above were re-measured against 22.23.4 deliberately.

## H. Remaining blockers and exact owner actions

Nothing further can proceed without these. They are independent, so they can be supplied in any order.

1. **Admin account.** In a terminal in the project folder, run `node --env-file=.env scripts/create-admin.mjs --prompt` and type the name, email and password. Do not send the password here.
2. **Aiven.** From the service page, provide the host, the `avnadmin` password and the CA certificate file. Port `19710`, database `defaultdb` and the plan details are already known. These are needed to create `research_and_beyond` and the `rb_app` runtime user, grant it only what the app uses, migrate the schema and data, and verify TLS and persistence.
3. **SMTP.** Confirm whether Hostinger business email is active for the domain. If it is, provide the mailbox host, port and credentials; if not, name the authorized provider. Also confirm an approved test recipient.
4. **GitHub.** Install the GitHub CLI and sign in, or create the private repository named `research-and-beyond` manually, then confirm explicitly that staging, the first commit and a push to `main` are authorized. Also say whether the 247 KB of superseded analysis documents in section D should be committed or excluded.
5. **Hostinger.** Panel access is needed to set the environment variables, run the deployment and check connectivity from inside that environment: DNS for the Aiven host, outbound TCP to 19710, verified TLS, a successful query, and SMTP on the chosen port. Two things cannot be guessed and must be read from that environment — the real outbound egress IP for Aiven's allowlist, and which proxy header the ingress overwrites. `TRUSTED_CLIENT_IP_HEADER` stays empty until that header is confirmed and direct access to Node is ruled out; while it is empty, every visitor shares a single bucket of 5 inquiries per 10 minutes, which would reject genuine leads under ad traffic.
6. **Legal approval.** Three answers are needed: how long inquiries are retained, the payment and cancellation wording to state, and whether the draft labels may be removed. Until then the pages stay marked as drafts and `noindex`, and the site should not carry paid advertising.

A local production server is still listening on loopback port 3100 from this session's verification; stopping it was not permitted from here, so please close that terminal.

## I. Changed files and rollback information

- Database and TLS — `src/lib/db.ts` (rewritten), new `scripts/pg-config.mjs`, and `scripts/{migrate,seed,create-admin}.mjs`.
- Business configuration — `src/lib/settings.ts`, `src/lib/public-contacts.ts`, `src/components/site/Footer.tsx`, `src/components/icons.tsx`, new `scripts/apply-business-settings.mjs`.
- Legal pages — `src/components/site/PolicyPage.tsx` (now reads approved settings; added sections on how we contact you, where data is processed and how long it is kept).
- Brand spelling — `src/app/admin/(panel)/layout.tsx`, `src/app/admin/login/page.tsx`, `src/components/RootLayout.tsx`, `src/components/site/LandingPage.tsx`, `src/lib/i18n.ts`, `src/lib/mail.ts`.
- Configuration, tests and report — `.env.example`, `.gitignore`, `tests/unit/public-launch.test.ts`, `tests/security/session-and-files.test.ts`, and this file.
- Rollback: the Prompt 01 baseline at `%LOCALAPPDATA%/ResearchAndBeyond-v2/launch01-baseline-20261130-215708` still stands for source. Database rollback uses the verified dumps in `%LOCALAPPDATA%/ResearchAndBeyond-v2/launch03-db-backup-20261201-194120` (before any write) and `...-20261201-200759` (after configuration), with checksums recorded alongside. To undo the configuration alone, restore the earlier dump or clear the 13 keys listed in `scripts/apply-business-settings.mjs`. The production template and copies of the backup and restore-verification tools are in `%LOCALAPPDATA%/ResearchAndBeyond-v2/launch03-production-config`.
- No dependency changed, no staging, commit, push, remote, DNS change or deployment occurred, and the real `.env` was not modified. Public uploads remain disabled. The original SG-RESTORE-01 safety gate remains open and mandatory before the roadmap's Batch 01.05; this emergency migration does not close it.

## J. Final status

**BLOCKED**

Every locally achievable task is finished and verified: the approved business configuration is live in the CMS and on the pages, verified TLS and a right-sized connection pool are in place, a certificate-verification defect was found and fixed, backups are proven restorable, and admin login, CMS access and lead persistence all work. Deployment is blocked only on the six owner actions in section H, of which SMTP and the trusted proxy header must be settled before any advertising spend.
