# Research & Beyond emergency launch 01

## A. Current application state

- The existing Next.js development server answers on loopback port 3100. PostgreSQL on loopback port 55432 passed read-only checks and returned four active services and one admin.
- Node.js 22.23.4 and npm 10.9.9 were used. Installed direct runtime versions match the manifest and lockfile. The older Batch 01.02 report recorded an npm Arborist failure. The current working tree already contains the testing tools, configuration, and tests. They were preserved. The current targeted install succeeded. The branch has no commits and the project files are untracked.
- Both homepages served localized content, service cards, navigation markup and a text inquiry form. The admin login page and signed-out CMS boundaries responded as expected. Inquiry persistence and both notification calls were exercised through mocks.

## B. Essential fixes completed

| Issue | Fix | Verification |
| --- | --- | --- |
| Inquiry requests could buffer without a byte limit. Public uploads relied on filename extensions. | Check declared length and cap the stream before parsing. With uploads disabled, the limit is 64 KiB. Disable public uploads by default, hide the attachment control, and reject attached files on the server. Clean up partially saved uploads after a failed save when uploads are enabled. | Mocked tests passed for declared and streamed oversize bodies, disabled attachments and valid text inquiries. Both homepages hid the attachment control. |
| CMS reads relied on a layout guard, and old cookies remained valid after password changes. | Guard each CMS page before data access. Keep the existing server-action and private-file checks. Bind new signed sessions to the current password hash and refresh the initiating session after a successful password change. Existing login cookies require re-authentication. | Signed-out CMS routes returned 307 and the private file endpoint returned 401. Existing session expiry and tampering tests passed. Live password changes were excluded from verification to protect existing data. |
| Proxy headers were accepted without an explicit trust boundary. | Accept only a configured, valid single IP address from a trusted ingress header. Bound in-memory buckets and rate-limit login by IP and by account. | Source review confirmed the fallback uses one shared bucket per limiter. Production ingress remains to be configured and verified. |
| Inquiry input and production defaults needed tighter handling. | Validate service IDs and calendar dates, restrict rendered social links to HTTP(S), add framing and permissions headers, verify PostgreSQL certificates when TLS is enabled, require STARTTLS for production SMTP on non-implicit-TLS ports, and suppress inquiry details from application mail logs. | Validation tests and response header checks passed. PostgreSQL provider TLS and live SMTP remain unverified. |
| Nodemailer 7.0.13 was affected by production advisories, including SMTP TLS hostname handling. | Upgrade Nodemailer alone to 10.1.4. Pass application-controlled recipient and reply-to fields as address objects and disable message file and URL access. | Isolated fresh production dependency install and offline mail assembly passed. Production npm audit no longer reports Nodemailer. [Nodemailer advisory](https://github.com/advisories/GHSA-r7g4-qg5f-qqm2) |

## C. Verification

- Application and test TypeScript checks passed. Production build passed with database and SMTP connection settings isolated from live services. Turbopack reported three warnings about broad filesystem tracing for upload paths. The generated trace manifests contained no environment files.
- Vitest passed 14 tests across five files after correcting a stale budget fixture and using one worker. The mocked inquiry route test verified the transaction call and both notification calls. Offline Nodemailer verification checked the assembled recipient and Reply-To.
- HTTP on port 3100 returned 200 for both homepages and the admin login. Verified signed-out redirects for the dashboard, inquiries list and detail, services, testimonials, FAQs and settings. The private-file endpoint returned 401.
- Production audit reported one high-severity Zod advisory for oversized constrained collections. The app uses scalar and object schemas without the affected collection validators, and inquiry requests are bounded. No Zod major upgrade was made. The audit listed no Next.js or React advisory at the installed versions. Next.js 16.4.6 includes the fixes from 16.4.5 and is outside the cited October image-optimization RCE range. [Zod advisory](https://github.com/advisories/GHSA-mrhx-c7xc-m3w5) [Next.js security release](https://github.com/vercel/next.js/releases/tag/v16.4.5) [Image optimization advisory](https://github.com/vercel/next.js/security/advisories/GHSA-2464-fhr4-w9xw)
- The execution policy rejected the isolated production startup command. Production start and signed-in CMS access were therefore left unverified. Playwright requires a verified isolated server, so browser E2E was skipped. The English page serves English content and metadata, but raw HTML declares Bangla until the existing boot script sets the language to English.

## D. Remaining launch blockers

- Verify production startup behind HTTPS, a successful admin login and CMS reads, real persistence on an isolated production-like database, and delivery of both emails through the selected SMTP provider. The current local environment has no SMTP host. Existing attachment downloads require the private attachment volume if historical files are needed.
- Configure trusted ingress to replace the chosen client-IP header, block direct access to Node, and impose request limits and timeouts. Without a trusted IP header, the inquiry limiter shares a five-request-per-ten-minute bucket across visitors. Keep public attachments disabled until file-content safety and storage are reviewed.
- Prompt 02 needs owner-approved contact email, phone, WhatsApp, Telegram and social links, approved claims and response time, verified service details and pricing, and approved privacy and terms content. Replace or hide the four sample testimonials and the sample statistics of 150+, 5+ and 20+.
- Establish the separate production backup and recovery procedure before public launch. SG-RESTORE-01 remains mandatory before the original roadmap's Batch 01.05.

## E. Hosting requirements

- Use a supported Node.js 22 release. Node 22.23.4 was verified. The package declares Node >=20.9. Build with `npm run build` and start with `npm start`. Set `PORT` or pass `--port`. Next.js defaults to 3000 and binds to all interfaces unless `--hostname` is specified. Keep the Node port behind the HTTPS ingress.
- PostgreSQL 14 or newer with the existing schema, a dedicated app login, and verified TLS for remote connections. Provide a strong random session secret of at least 32 characters and secure cookies over HTTPS.
- Estimate 1 vCPU and 1 GiB RAM for one low-traffic Node instance with a separate PostgreSQL server. Allow roughly 2 vCPU and 4 GiB RAM for builds to accommodate compilation and typechecking. These are starting estimates rather than measured limits.
- Persist and back up PostgreSQL. Keep historical attachments on a private persistent volume outside the public directory. Build output and the app source must be shipped without local environment files or private storage.
- SMTP requires a verified sender and an owner inbox, credentials if required, and implicit TLS or STARTTLS. Verify confirmation and notification delivery before ad traffic.
- Environment variable names — `NODE_ENV`, `PORT`, `SITE_URL`, `DATABASE_URL`, `DATABASE_SSL`, `NODE_EXTRA_CA_CERTS`, `SESSION_SECRET`, `COOKIE_SECURE`, `TRUSTED_CLIENT_IP_HEADER`, `PUBLIC_UPLOADS_ENABLED`, `UPLOAD_DIR`, `MAX_UPLOAD_MB`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM`, `NOTIFY_EMAIL`. Optional provisioning variables — `ADMIN_NAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`.

## F. Changed files and safety

- Config and dependencies — `.env.example`, `next.config.mjs`, `package.json`, `package-lock.json`. The lockfile changed only its root dependency declaration and Nodemailer entry.
- Admin — the ten CMS page files under `src/app/admin/(panel)`, `src/app/admin/actions.ts`, and `src/app/admin/login/page.tsx`.
- Public and shared code — `src/app/api/inquiries/route.ts`, `src/components/site/{Footer,InquiryForm,LandingPage}.tsx`, `src/lib/{auth,db,mail,rate-limit,session,uploads,validation}.ts`.
- Tests and report — `tests/integration/{inquiry-route,validation}.test.ts` and this report.
- The rollback baseline is at `%LOCALAPPDATA%/ResearchAndBeyond-v2/launch01-baseline-20261130-215708`. It contains the original source, config, tests, manifests and Nodemailer package. Restore the affected files and prior locked package to roll back. The existing database was used only for read checks. The real `.env`, schema, records, database roles and private attachments were left intact. No staging, commits, pushes, remote changes, migrations, seeds, DNS changes or deployment occurred.

## G. Final status

**READY WITH LIMITATIONS**
