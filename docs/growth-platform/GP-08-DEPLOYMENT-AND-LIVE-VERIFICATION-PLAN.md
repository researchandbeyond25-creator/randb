# GP-08.6 / GP-08.7 — Deployment and Live Verification Plan

**Stage gates:** GP-08.6 (deployment) and GP-08.7 (live operational verification). **Neither has
been executed.** Nothing was uploaded, deployed or activated while writing this plan, and no
production service was contacted. Each stage needs its own explicit authorization.

Prerequisites, in order and without exception: GP-08.2 preflight recorded, GP-08.3 credentials
rotated and verified, GP-08.4 rehearsal passed, GP-08.5 production migration applied and
verified.

---

## 1. GP-08.6 — deployment

### 1.1 What is deployed

The frozen release-candidate archive described in GP-08-RELEASE-CANDIDATE-MANIFEST.md, built from
the GP-07 checkpoint commit recorded there, verified by its SHA-256 before use. Nothing is
rebuilt from an unfrozen working tree, and the archive is not edited after its checksum is taken.

### 1.2 Steps

| # | Step | Note |
| --- | --- | --- |
| 6.1 | Verify the archive checksum on the host | `sha256sum` matches the manifest. A mismatch stops the deployment |
| 6.2 | Keep the current deployment retrievable | Copy the existing application directory aside, or confirm the previous commit can be checked out. This is the rollback |
| 6.3 | Unpack beside the running application, not over it | Swap at the end, so a failed build never leaves a half-replaced tree serving |
| 6.4 | Install dependencies for the build | **`npm ci`** — the full install — against the archive's lockfile. The lockfile is in the archive for exactly this reason. **Corrected by GP-08.2-R (was `npm ci --omit=dev`, which cannot build this application):** `typescript` is needed for the `@/*` path alias in `tsconfig.json` and `@tailwindcss/postcss` for the CSS pipeline, and both are devDependencies. Verified in a disposable extraction of the frozen archive: `--omit=dev` installs cleanly and then fails the build with five `Module not found: '@/components/admin/kit/…'` errors; the full install builds |
| 6.5 | Set the production environment | Names from GP-08-PRODUCTION-PREFLIGHT-CHECKLIST.md §6, values from the owner's own store. `COMMS_LIVE_SEND` and `MARKETING_LIVE_DELIVERY` stay unset at this point |
| 6.6 | Build | `npm run build` — this project builds with **webpack** (`next build --webpack`). A build failure here, after a clean local build, is almost always a Node version or memory limit difference: check both before changing any source |
| 6.6a | Prune, **only if the hosting workflow supports a post-build command** | `npm prune --omit=dev` after a successful build. Verified locally: 69 packages remain, `typescript` is gone, `.next/BUILD_ID` survives and `next start` serves. Hostinger's managed Node flow installs and builds for you and is not documented to accept arbitrary post-build commands, so treat this step as optional and skip it rather than force it |
| 6.7 | Start / restart | Through Hostinger's process manager, not a bare `npm start` in a shell that will exit |
| 6.8 | Smoke the public site | Home in both languages, one service, one project, the inquiry form page. HTTP 200 and the expected titles |
| 6.9 | Smoke the panel | `/admin` redirects to the login screen when signed out; sign in; the dashboard, one lead, one report and the SEO workspace all open |
| 6.10 | Enable administrator email | Set `COMMS_LIVE_SEND`, restart, send **one** message to an internal address, confirm receipt, then leave it enabled. Never a customer address for a test |

### 1.3 Deployment rollback

Redeploy the previous application directory or commit and restart. The schema is additive, so an
older build runs against the migrated database (GP-08-MIGRATION-AND-ROLLBACK-PLAN.md §4). Data
written in the meantime into new tables simply stops being read.

---

## 2. GP-08.7 — live operational verification

These are the checks that **could not** be made locally, and they are the reason this stage
exists rather than being folded into deployment. Each one has a recorded answer.

| # | Check | Method | Pass condition |
| --- | --- | --- | --- |
| 7.1 | Response headers in production | `curl -I` on the home page and `/admin` | CSP with a per-request nonce, no `unsafe-inline`/`unsafe-eval` in `script-src`; HSTS; `X-Frame-Options`; `nosniff`; `Referrer-Policy`; `Permissions-Policy`; COOP; `/admin` carrying `X-Robots-Tag: noindex, nofollow`. `style-src 'unsafe-inline'` is expected and documented |
| 7.2 | The nonce really varies | Two requests, compare the `script-src` nonce and the tags that carry it | Different per request, and every script tag carries that request's nonce |
| 7.3 | Secure cookies | Sign in over https and inspect `rb_admin_session` | `Secure`, `HttpOnly`, `SameSite=Lax`, `Path=/`. `rb_consent` is `Secure`, `SameSite=Lax`, and deliberately **not** `HttpOnly` |
| 7.4 | Hostinger's forwarded headers | One request to a diagnostic route, comparing the observed chain with `TRUSTED_CLIENT_IP_HEADER` / `TRUSTED_PROXY_HOPS` | The configured header and hop count match what the proxy actually appends. This is the one GP-07 could only verify locally |
| 7.5 | Rate limiting under real ingress | A bounded burst against the inquiry endpoint from one client | The limit holds, one bucket row is created, and no inquiry row is written by the refused requests. Stop at the limit; do not stress the host |
| 7.6 | Inquiry round trip | One real submission from the public form | The lead appears in the panel, the notification email arrives internally, the attachment (if any) is stored in R2 and downloads only through the authorized route |
| 7.7 | Private media | Fetch an uploaded object's R2 URL directly, then through the application | Direct access refused; application access works for an authorized administrator only |
| 7.8 | Consent, server side | Load the site with no decision; check the network panel | No analytics or marketing request before a decision; `rb_consent` only after one; withdrawal purges the rows and later collection is refused |
| 7.9 | Authorization in production | Sign in as a non-owner role and open a screen it does not hold | Redirect to `/admin/not-permitted`, and the dashboard's figures labelled "Your leads only" unless `dashboard.company_metrics` is granted (GP-08.1) |
| 7.10 | SEO surfaces | `robots.txt`, `sitemap.xml`, one page's structured data | Served, correct host, only sitemap-eligible pages listed |
| 7.11 | Backups | One on-demand backup, restored into an isolated copy | The production dump restores and the copy is a working database |
| 7.12 | Retention | `scripts/retention.mjs --dry-run` against production | Reports what it *would* delete. **There is no scheduler**: whoever operates this must schedule it, and GP-08.8 records how |

### 2.1 What is deliberately **not** done here

Live advertising activation. `MARKETING_LIVE_DELIVERY` stays unset through GP-08.7. Enabling it
is GP-08.8 and is separately authorized; no earlier stage implies it, and no advertising request
is sent to any vendor before it.

---

## 3. Exit criteria and handover

GP-08.6 is complete when the frozen archive is serving, both smoke sets pass, and administrator
email has delivered exactly one internal message. GP-08.7 is complete when every check in §2 has
a recorded answer and each failure has either been fixed or been written into the accepted
limitations.

Carried into GP-08.8 (campaign readiness and handover), which remains separately authorized: the
retention schedule, the advertising activation decision, vendor-side integration acceptance,
the GTM work that remains partial, and the deferred Google Ads server-side conversion upload.
