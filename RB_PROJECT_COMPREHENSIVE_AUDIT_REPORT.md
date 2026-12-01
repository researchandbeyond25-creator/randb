# R&B Project Comprehensive Existing Codebase Audit

**Audit date:** 24 November 2026 (Asia/Dhaka)  
**Repository path:** `D:\MoynullHasan\personal\RBOP_OPERATING_SYSTEM\research-and-beyond`  
**Audit mode:** Read-only, evidence-based audit  
**Evidence labels:** SOURCE VERIFIED, RUNTIME VERIFIED, TEST VERIFIED, DOCUMENTATION ONLY, INFERRED, NOT VERIFIED  

> No secret value is reproduced in this report. Environment variables are named only. No application source, schema, dependency, environment setting, or runtime data was changed during this audit. The only file created by the audit is this report.

## Table of Contents

1. [Executive Summary](#1-executive-summary)
2. [Audit Scope and Methodology](#2-audit-scope-and-methodology)
3. [Repository and Git Snapshot](#3-repository-and-git-snapshot)
4. [Project Purpose and Business Domain](#4-project-purpose-and-business-domain)
5. [Annotated Repository Structure](#5-annotated-repository-structure)
6. [Technology Stack](#6-technology-stack)
7. [Existing System Architecture](#7-existing-system-architecture)
8. [Complete Module and Feature Inventory](#8-complete-module-and-feature-inventory)
9. [Frontend Audit](#9-frontend-audit)
10. [Backend Audit](#10-backend-audit)
11. [Complete API Inventory](#11-complete-api-inventory)
12. [Database Architecture and ERD](#12-database-architecture-and-erd)
13. [Authentication and Authorization](#13-authentication-and-authorization)
14. [Security Audit](#14-security-audit)
15. [Hardcoded Content and Configuration](#15-hardcoded-content-and-configuration)
16. [Business Workflows and Data Flow](#16-business-workflows-and-data-flow)
17. [Admin Panel Assessment](#17-admin-panel-assessment)
18. [Code Quality and Technical Debt](#18-code-quality-and-technical-debt)
19. [Performance and Scalability](#19-performance-and-scalability)
20. [Dependencies and External Integrations](#20-dependencies-and-external-integrations)
21. [Testing and Verification Results](#21-testing-and-verification-results)
22. [Environment and Deployment](#22-environment-and-deployment)
23. [Consolidated Bug and Issue Register](#23-consolidated-bug-and-issue-register)
24. [Project Completion and Maturity Assessment](#24-project-completion-and-maturity-assessment)
25. [Existing Code Reusability Assessment](#25-existing-code-reusability-assessment)
26. [Requirements Gaps](#26-requirements-gaps)
27. [Stakeholder Clarification Questions](#27-stakeholder-clarification-questions)
28. [Preliminary Prioritized Recommendations](#28-preliminary-prioritized-recommendations)
29. [Audit Limitations and Unverified Areas](#29-audit-limitations-and-unverified-areas)
30. [Independent Architect Handover Summary](#30-independent-architect-handover-summary)
31. [Final Audit Conclusion](#31-final-audit-conclusion)

## 1. Executive Summary

Research and Beyond is a standalone, bilingual Bangla/English lead-generation and content-management web application for a research, statistics, data-science, machine-learning, and behavioral-research consultancy. It is a Next.js monolith: React server/client components render the public funnel and admin panel; Next.js route handlers and server actions implement backend behavior; PostgreSQL stores content, administrators, and project inquiries; private uploads are stored on the local filesystem; Nodemailer handles notifications.

The application is substantially implemented. Runtime checks confirmed both public language routes, database-backed rendering, admin-route redirection, unauthenticated denial of private file access, sitemap/robots delivery, security headers, a successful TypeScript check, and a successful production build. The local PostgreSQL 17.10 schema contains all seven code-defined tables. However, mutation workflows were deliberately not exercised during this audit, no automated test suite exists, and real SMTP delivery remains unverified.

The most important risks are: two direct production dependencies with high-severity advisories; request bodies/files being parsed and buffered before the configured upload limit can protect process memory; stateless sessions remaining valid after a password change; disabled PostgreSQL certificate verification when SSL is enabled; extension-only upload validation; and process-local/spoofable rate limiting. Production readiness is further limited by the lack of CI, automated tests, health/monitoring facilities, a migration ledger, durable/shared object storage, and verified backup/restore automation.

The repository contains **11 major functional modules**, **2 explicit HTTP API endpoints**, **12 server-action operations**, and **7 database entities**. This audit classifies **7 features as VERIFIED FUNCTIONAL** and **4 as PARTIALLY IMPLEMENTED**; other implemented features remain runtime-unverified. It records **25 issues: 0 Critical, 3 High, 10 Medium, 7 Low, and 5 Informational**. An overall completion percentage is intentionally not supplied because no approved requirements baseline or acceptance criteria exist.

## 2. Audit Scope and Methodology

### Scope

- Inspected all 83 non-generated files visible at audit start, excluding detailed traversal of `node_modules`, `.next`, binary PNG contents, and ignored runtime upload storage.
- Inspected application routes, components, server actions, route handlers, database scripts/schema, dependencies/lockfile, configuration, documentation, public assets, and generated build state.
- Examined the running local database only through read-only metadata/count queries; no application record values, hashes, credentials, or secrets were retrieved.
- Performed non-mutating HTTP GET/header checks against the already-running local development server.
- Used earlier same-session typecheck/build output as execution evidence; those commands occurred before the audit-only request.

### Method

1. Repository/file inventory and line-count mapping.
2. Manifest/lockfile and import/export inspection.
3. Route, action, SQL, validation, authentication, upload, and email flow tracing.
4. Read-only PostgreSQL catalog comparison with `db/schema.sql`.
5. Safe HTTP status/header/access-control checks.
6. Dependency inventory and audit-output review.
7. Cross-check against README claims and production instructions.
8. Pre-report aggregate SHA-256 over 83 non-generated, non-report files for final integrity comparison.

### Evidence standard

All material claims below cite repository-relative file/line evidence or explicitly identified runtime commands. “RUNTIME VERIFIED” means observed in this local environment on 24 November 2026; it does not imply production verification.

## 3. Repository and Git Snapshot

| Item | Finding | Evidence | Confidence |
|---|---|---|---|
| Project | `research-and-beyond`, version `2.0.0` | `package.json:2-5` | High |
| Structure | Standalone application, not a monorepo | Root inventory; one manifest | High |
| Git repository | **Not available**: no `.git` directory at or above the provided root | `git rev-parse --show-toplevel` failed | High |
| Branch/commit/history | Not verifiable | Git metadata absent | High |
| Working-tree status | Not verifiable through Git | Git metadata absent | High |
| Initial audit files | 83 non-generated files, excluding `.next`, `node_modules`, and `storage` | Audit inventory | High |
| Existing generated artifacts | `.next/`, `next-env.d.ts`, `tsconfig.tsbuildinfo` | Initial root snapshot | High |
| Existing dependency state | `node_modules/` and `package-lock.json` present | Initial root snapshot | High |
| Existing local configuration | `.env` present and ignored; values not included here | `.gitignore:4-5`; initial snapshot | High |
| Pre-audit setup side effects | `.env`, lockfile, build artifacts and generated `AGENTS.md` existed at audit start from earlier setup work | Initial timestamps and prior session context | High |

Recent commit history and pre-existing uncommitted changes cannot be distinguished without `.git`. This is a material handover limitation.

## 4. Project Purpose and Business Domain

### Confirmed business requirements

- Present a bilingual, single-page consultancy funnel in Bangla (`/`) and English (`/en`). `src/app/page.tsx:3-9`, `src/app/en/page.tsx:3-8` — **SOURCE VERIFIED, High**.
- Advertise research/data services, process, organizational claims/statistics, testimonials, FAQs, and contact options. `src/components/site/LandingView.tsx:33-44` — **SOURCE VERIFIED, High**.
- Capture project requests containing client identity/contact, service, budget, deadline, description, and optional files. `src/components/site/InquiryForm.tsx:174-336`; `src/app/api/inquiries/route.ts:43-108` — **SOURCE VERIFIED, High**.
- Generate a reference code, persist the inquiry, notify the organization, and auto-reply to the client. `src/app/api/inquiries/route.ts:97-143` — **SOURCE VERIFIED, High**.
- Permit authenticated administrators to triage inquiries, maintain internal notes/statuses, download private attachments, and delete inquiry data. `src/app/admin/actions.ts:23-48`; `src/app/admin/(panel)/inquiries/[id]/page.tsx:87-154` — **SOURCE VERIFIED, High**.
- Permit administrators to manage services, testimonials, FAQs, contact/social/about/stat content, and their password. `src/app/admin/actions.ts:50-182`; `src/lib/settings.ts:16-75` — **SOURCE VERIFIED, High**.

### Target users and stakeholders

| Actor | Confirmed responsibility |
|---|---|
| Visitor/prospective client | Review offerings, switch language/theme, contact via external channels, submit project requirement and files. |
| Administrator | Authenticate; review/triage/delete inquiries; download files; manage content and site settings; change own password. |
| Project owner/consultancy team | Receive notifications and respond outside the system using email/phone/WhatsApp/Telegram. |

Only one application role (`admin`) exists. There is no client account, researcher/staff account, assignment, quotation, payment, delivery, invoice, or project-execution module.

### Primary commercial logic

- Services can have optional starting prices in BDT; inquiries capture budget bands. `db/schema.sql:13-25`; `src/lib/options.ts:6-13`.
- The system is a lead funnel, not a transaction platform. No checkout, payment gateway, contract, invoicing, or revenue ledger exists. **SOURCE VERIFIED, High**.

### Inferred requirements

- A small consultancy team likely uses the admin panel as a lightweight lead inbox. This is inferred from a single admin role, three statuses, internal notes, and contact links.
- The expected initial deployment is one VPS/one Node process with local disk. This is stated as recommended and is assumed by the in-memory rate limiter and upload store. `README.md:143-198`; `src/lib/rate-limit.ts:1-3`.

### Unknown requirements requiring clarification

- Legal basis, consent text, privacy notice, and retention period for personal/research data.
- Whether attachments may contain sensitive, regulated, medical, academic, or proprietary data.
- Required team roles, ownership/assignment, SLA, quotation, payment, and project lifecycle.
- Whether sample claims, testimonials, and statistics are approved for publication.
- Required recovery objectives, hosting region, audit logging, and compliance controls.

## 5. Annotated Repository Structure

```text
research-and-beyond/
├── .env                       # Local values; ignored; existed before audit (not inspected for reporting)
├── .env.example               # 17 required/optional environment keys
├── .gitignore                 # Ignores secrets, builds, uploads, logs, TS cache
├── .next/                     # Generated Next build/dev artifacts (not detailed)
├── .qodo/                     # Tool metadata; no application source found
├── AGENTS.md                  # Next-generated agent guidance; existed at audit start
├── db/
│   ├── schema.sql             # Seven-table PostgreSQL schema plus v1 upgrade SQL and indexes
│   └── seed-data.mjs          # Four services, four sample reviews, six FAQs
├── node_modules/              # Generated dependencies (not detailed)
├── public/
│   ├── brand/                 # Full logo, mark, and Open Graph PNG
│   └── robots.txt             # Crawler policy
├── scripts/
│   ├── migrate.mjs            # Executes schema.sql
│   ├── seed.mjs               # Seeds only empty content tables in one transaction
│   └── create-admin.mjs       # Creates/resets an admin with scrypt hash
├── src/
│   ├── app/
│   │   ├── admin/             # Login, protected admin pages, and server actions
│   │   ├── api/               # Inquiry POST and private file GET handlers
│   │   ├── en/page.tsx        # English landing route
│   │   ├── layout.tsx         # Fonts, metadata base, theme boot script
│   │   ├── page.tsx           # Bangla landing route
│   │   ├── sitemap.ts         # Bilingual sitemap
│   │   └── globals.css        # Tailwind theme, components, animation/responsive styles
│   ├── components/
│   │   ├── admin/             # Admin shell, navigation, badges, fields, delete confirmation
│   │   └── site/              # Public funnel sections and interactive widgets
│   └── lib/                   # DB, auth/session, validation, uploads, mail, i18n, settings, types
├── package.json               # Scripts and semver ranges
├── package-lock.json          # Reproducible resolved dependency graph
├── next.config.mjs            # External packages and response headers
├── postcss.config.mjs         # Tailwind PostCSS plugin
├── README.md                  # Setup, operations, deployment, security and claimed test history
└── tsconfig.json              # Strict TypeScript/Next config
```

No legacy/duplicate application directory was found. `.next`, `node_modules`, `next-env.d.ts`, and `tsconfig.tsbuildinfo` are generated. No test, CI, Docker, lint, infrastructure-as-code, or deployment-manifest directory exists.

## 6. Technology Stack

Resolved versions come from `package-lock.json`/`npm ls`, not only manifest ranges.

| Technology | Version | Purpose | Location | Observations |
|---|---:|---|---|---|
| Node.js | Runtime observed 22.16.0; minimum 20.9 | Server/runtime/scripts | `package.json:16-18` | Local runtime satisfies requirement. |
| TypeScript | 5.9.3 | Strict application typing | `tsconfig.json:2-22` | `strict: true`; library checks skipped. |
| Next.js | 16.4.6 | App Router, SSR, route handlers, server actions, build | `package.json:20` | Monolithic frontend/backend. |
| React / React DOM | 19.3.1 | UI and client interaction | `package.json:23-24` | Server and client components. |
| PostgreSQL | Server observed 17.10; docs require 14+ | Persistent data | `db/schema.sql`, `src/lib/db.ts` | Direct SQL via `pg`; no ORM. |
| `pg` | 8.23.1 | Pool/client DB access | `src/lib/db.ts:1-43` | Pool max 10; parameterized queries. |
| Zod | 3.25.76 | Request/admin form validation | `src/lib/validation.ts` | Direct dependency has high audit advisory. |
| Nodemailer | 7.0.13 | SMTP notifications | `src/lib/mail.ts` | Direct dependency has high audit advisory; real SMTP unverified. |
| Tailwind CSS | 4.3.5 | Styling | `src/app/globals.css`, `postcss.config.mjs` | No separate UI library. |
| Node `crypto` | Built-in | scrypt passwords, HMAC sessions, random file names | `password.ts`, `session.ts`, `uploads.ts` | No external auth library. |
| Local filesystem | OS filesystem | Private inquiry uploads | `src/lib/uploads.ts:7-75` | Not shared/durable on serverless/horizontal deployments. |
| Browser localStorage | Web API | Theme preference | `ThemeToggle.tsx:10-20` | No general state-management library. |
| npm | lockfile v3 | Package management | `package-lock.json` | Two extraneous optional-image packages observed in `node_modules`. |

Not present: ORM/ODM, Redux or equivalent, REST client library, cache, queue, job worker, analytics, payment/SMS provider, object storage, test framework, linter, Docker, CI/CD, observability SDK.

## 7. Existing System Architecture

### Architecture diagram

```mermaid
flowchart LR
    V[Visitor browser] -->|GET / or /en| SSR[Next.js server components]
    SSR --> DATA[lib/data + direct SQL]
    DATA --> PG[(PostgreSQL)]
    V -->|multipart POST /api/inquiries| API[Inquiry route handler]
    API --> VAL[Zod + upload checks + rate limit]
    API --> FS[(Private local upload directory)]
    API --> PG
    API --> MAIL[Nodemailer]
    MAIL --> SMTP[SMTP or development console]
    A[Admin browser] -->|signed HttpOnly cookie| ADMIN[Protected admin routes]
    ADMIN --> AUTH[HMAC session + admins table]
    AUTH --> PG
    ADMIN -->|Next server actions| ACT[Admin actions]
    ACT --> PG
    ACT --> FS
    ADMIN -->|GET /api/admin/files/:id| FILE[Protected file stream handler]
    FILE --> PG
    FILE --> FS
```

### Request-response lifecycle

- Public GET: server component calls `getLandingData`, which concurrently reads active services/testimonials/FAQs and settings, localizes them, and renders HTML. `src/lib/data.ts:27-73`.
- Inquiry POST: process-local rate limit → parse multipart body → honeypot → Zod/extension/size validation → service lookup → filesystem write → DB transaction → asynchronous mail attempts → JSON response. `src/app/api/inquiries/route.ts:15-143`.
- Admin GET/action: signed cookie is decoded/HMAC-verified; admin row existence is checked; protected layout/actions then query/update DB. `src/lib/auth.ts:28-39`; `src/app/admin/actions.ts:24-182`.

### Strengths

- Small, coherent module boundaries and strict TypeScript.
- SQL values are parameterized; user search input is not concatenated as a value.
- DB transaction covers inquiry row, reference update, and file metadata inserts.
- Server-side authorization is repeated at action/route boundaries, not only hidden in UI.
- Language fallback is centralized and FAQ question/answer language is kept consistent. `src/lib/data.ts:62-70`.
- File download forces attachment/octet-stream and checks a normalized root path. `src/app/api/admin/files/[id]/route.ts:23-43`.

### Architectural limitations

- Direct SQL is spread across page components, route handlers, actions, and scripts; there is no repository/service layer.
- Server actions combine validation, authorization, persistence, cache invalidation, and navigation.
- Process-local rate limits and disk storage bind the design to one stateful process/host.
- No durable job queue: email is awaited in the request path and retried nowhere.
- No domain events, audit log, role model, or session store.
- Migration history is one mutable schema file rather than ordered, reversible migrations.

No circular import was identified from the inspected import graph.

## 8. Complete Module and Feature Inventory

The table counts 11 major modules. “Verified” is deliberately narrow.

| Module | Feature | Frontend | Backend/DB | Integration | Tests | Status | Evidence |
|---|---|---|---|---|---|---|---|
| Public landing | Bangla route and rendered content | Yes | DB reads | PostgreSQL | HTTP check | **VERIFIED FUNCTIONAL** | `/` returned 200 with Bangla text/form; `page.tsx:3-9` |
| Public landing | English route and rendered content | Yes | DB reads | PostgreSQL | HTTP check | **VERIFIED FUNCTIONAL** | `/en` returned 200; `en/page.tsx:3-8` |
| Public landing | DB-backed services/reviews/FAQs/settings fallback | Yes | `getLandingData` | PostgreSQL | HTTP + read-only counts | **VERIFIED FUNCTIONAL** | `data.ts:27-73`; runtime 4/4/6 rows |
| Public UX | Theme, motion, counters, slider, FAQ, mobile nav | Yes | None | localStorage/browser APIs | README claim only | IMPLEMENTED — NOT RUNTIME VERIFIED | `ThemeToggle.tsx`; `MotionProvider.tsx`; `Testimonials.tsx` |
| Internationalization | Language switch, localized dictionaries/fallback | Yes | Server localization | None | No automated tests | IMPLEMENTED — NOT RUNTIME VERIFIED | `i18n.ts`; `LangSwitch.tsx:8-40` |
| Inquiry intake | Client form and server persistence | Yes | Route + inquiries table | PostgreSQL | No mutation in audit | IMPLEMENTED — NOT RUNTIME VERIFIED | `InquiryForm.tsx:63-97`; API route |
| Inquiry intake | Upload validation/storage/metadata | Yes | Local FS + `inquiry_files` | Filesystem | No mutation in audit | **PARTIALLY IMPLEMENTED** | Extension/size checks exist; content scan/pre-parse limit/atomic cleanup gaps |
| Inquiry intake | Reference code and success state | Yes | DB-generated sequence-derived code | PostgreSQL | Not submitted in audit | IMPLEMENTED — NOT RUNTIME VERIFIED | `route.ts:97-108,143`; `format.ts:66-70` |
| Notifications | Admin notification and client reply | Success UI only | HTML/text mail generation | SMTP/console | Real SMTP not tested | **PARTIALLY IMPLEMENTED** | `mail.ts:23-105`; `route.ts:115-141` |
| Authentication | Admin login/logout/session/password change | Yes | Admin table + HMAC cookie | None | Guard only checked | **PARTIALLY IMPLEMENTED** | Login exists; no reset/MFA/revocation; session survives password change |
| Authorization | Protected admin pages/actions | Redirect/UI | `requireAdmin` on actions | PostgreSQL | HTTP denial check | **VERIFIED FUNCTIONAL** | `/admin*` 307; `auth.ts:35-39`; actions |
| Admin dashboard | Counts and recent requests | Yes | Aggregate/direct SQL | PostgreSQL | Unauthenticated redirect only | IMPLEMENTED — NOT RUNTIME VERIFIED | `admin/(panel)/page.tsx:18-100` |
| Inquiry admin | List/search/status filter/pagination | Yes | Parameterized query | PostgreSQL | Not authenticated in audit | IMPLEMENTED — NOT RUNTIME VERIFIED | `inquiries/page.tsx:22-185` |
| Inquiry admin | Detail/status/internal note/delete | Yes | Server actions | PostgreSQL/FS | Not mutated | IMPLEMENTED — NOT RUNTIME VERIFIED | detail page; `actions.ts:24-48` |
| Private files | Reject unauthenticated download | Link | Protected GET | PostgreSQL/FS | HTTP check | **VERIFIED FUNCTIONAL** | `/api/admin/files/1` returned 401 |
| Private files | Authenticated streaming download | Link | Stream handler | PostgreSQL/FS | No valid uploaded file | IMPLEMENTED — NOT RUNTIME VERIFIED | `api/admin/files/[id]/route.ts:12-44` |
| Service CMS | List/create/edit/activate/order/price/delete | Yes | Server actions + table | PostgreSQL | Not mutated | IMPLEMENTED — NOT RUNTIME VERIFIED | service pages; `actions.ts:51-85` |
| Testimonial CMS | List/create/edit/rating/activate/delete | Yes | Server actions + table | PostgreSQL | Seed content is mock | PLACEHOLDER / MOCK + IMPLEMENTED CMS | `seed-data.mjs:84-118`; testimonial pages |
| FAQ CMS | List/create/edit/activate/delete | Yes | Server actions + table | PostgreSQL | Not mutated | IMPLEMENTED — NOT RUNTIME VERIFIED | FAQ pages; `actions.ts:124-155` |
| Settings CMS | Contact/social/about/stats editing | Yes | Upserts | PostgreSQL | Not mutated | IMPLEMENTED — NOT RUNTIME VERIFIED | `settings.ts:16-75`; settings page |
| SEO | Bilingual sitemap | N/A | Metadata route | None | HTTP check | **VERIFIED FUNCTIONAL** | `/sitemap.xml` 200 XML; `sitemap.ts:4-10` |
| SEO/security headers | robots, no-index admin, baseline headers | N/A | Next headers/static file | None | HTTP headers | **VERIFIED FUNCTIONAL** | `next.config.mjs:6-20`; runtime headers |
| Operations | Local/VPS setup instructions | N/A | npm scripts | PostgreSQL/Nginx/PM2 | Earlier setup/build | **PARTIALLY IMPLEMENTED** | No CI, health check, monitoring, automated backup/restore |

**Count basis:** 7 VERIFIED FUNCTIONAL rows and 4 PARTIALLY IMPLEMENTED rows. README test claims are not counted as independent test evidence.

## 9. Frontend Audit

### 9.1 Page and route inventory

| Route | Component | Access | Data source | Status |
|---|---|---|---|---|
| `/` | `src/app/page.tsx` | Public | DB via `getLandingData('bn')` | Verified 200 |
| `/en` | `src/app/en/page.tsx` | Public | DB via `getLandingData('en')` | Verified 200 |
| `/admin/login` | `src/app/admin/login/page.tsx` | Public; redirects if signed in | `admins` on submit | Verified page 200; login not exercised |
| `/admin` | Admin dashboard | Admin | Inquiry aggregates | Verified redirect when signed out |
| `/admin/inquiries` | Inquiry list | Admin | `inquiries`, file counts | Implemented, protected |
| `/admin/inquiries/[id]` | Inquiry detail/editor | Admin | `inquiries`, `inquiry_files` | Implemented, protected |
| `/admin/services` | Service list | Admin | `services` | Implemented, protected |
| `/admin/services/[id]` | Service create/edit (`new` uses same route) | Admin | `services` | Implemented, protected |
| `/admin/testimonials` | Review list | Admin | `testimonials` | Implemented, protected |
| `/admin/testimonials/[id]` | Review create/edit | Admin | `testimonials` | Implemented, protected |
| `/admin/faqs` | FAQ list | Admin | `faqs` | Implemented, protected |
| `/admin/faqs/[id]` | FAQ create/edit | Admin | `faqs` | Implemented, protected |
| `/admin/settings` | Settings/password | Admin | `settings`, `admins` | Implemented, protected |
| `/sitemap.xml` | Metadata route | Public | `SITE_URL` | Verified 200 |
| `/robots.txt` | Static file | Public | Static | Verified 200 |

There is no custom global error page, loading page, public 404 implementation, client dashboard, registration, password-reset page, privacy/terms page, or contact-history page.

### 9.2 UI/UX and accessibility

Strengths:

- Semantic sections/headings, skip link, form labels, status/alert roles, accordion ARIA, slider controls, focus movement to validation errors, reduced-motion handling, responsive overflow wrappers, empty states, and delete confirmation are implemented. Evidence: `LandingView.tsx:24-44`; `InquiryForm.tsx:46-51,159-336`; `Faq.tsx:41-70`; `MotionProvider.tsx:13-46`.
- JavaScript enhancement is progressive for content; motion elements are hidden only after client setup. `MotionProvider.tsx:5-10`.
- Admin lists use responsive horizontal scrolling and empty states.

Gaps/risks:

- No automated accessibility audit or real-browser audit was executed in this audit; README claims are documentation only.
- Inquiry file picker silently truncates selections beyond five on the client (`slice(0, MAX_FILES)`) instead of notifying before submit. `InquiryForm.tsx:53-59`.
- The form uses `noValidate`; all authoritative validation is server-side, but a network round trip is required for basic errors. This is valid design, not necessarily a defect.
- Admin form errors are reduced to the first message and placed in the query string, losing per-field context and entered values after redirect. `actions.ts:20,55-56`; `ui.tsx:60-66`.
- No explicit loading UI/error boundary exists for DB failures.

### 9.3 Frontend data integration

- Public services, testimonials, FAQs, and settings are real PostgreSQL data; hero/process/core dictionary copy is source-controlled in `src/lib/i18n.ts`.
- Inquiry submit uses the real `POST /api/inquiries`; it is not mock data. `InquiryForm.tsx:70-96`.
- Admin pages directly query PostgreSQL as server components and invoke server actions; there is no REST layer between them.
- Seeded testimonials are explicitly mock/sample content and were visible in runtime HTML. `db/seed-data.mjs:84-118` — **RUNTIME + SOURCE VERIFIED**.
- Default example contact values and sample statistics are visible when the settings table is empty; runtime database showed zero settings and HTML contained example placeholders. `settings.ts:16-74` — **RUNTIME VERIFIED**.

### 9.4 Frontend code quality

Component decomposition is generally sensible. The largest client component is `InquiryForm.tsx` (344 physical lines) and the dictionary (`i18n.ts`) is 419 lines. There is no external state library; local state is appropriate at current scale. Type safety is strong. No React error boundary, component tests, bundle report, or automated linting exists.

## 10. Backend Audit

### Entry points and organization

- Next.js route handlers: inquiry submission and file download.
- Next.js server actions: login, logout, all admin mutations.
- Direct `pg` pool helpers and a transaction wrapper: `src/lib/db.ts:8-42`.
- Operational scripts: schema execution, seed, admin create/reset.

### Validation and errors

- Public and admin form validation is centralized in Zod. `validation.ts:9-119`.
- Inquiry API returns structured JSON for 400/429/500 and logs server-side errors. `route.ts:22-49,109-112`.
- Admin actions use redirects with one error string; DB errors have no local handling and fall through to Next error behavior.
- File handler returns 401/404 and a streamed response with safe disposition headers.

### Data integrity/transaction observations

- Inquiry DB writes are transactional; filesystem writes are not part of that transaction.
- If `saveUploads` writes one file and then throws on a later file, the awaiting assignment never completes, leaving `savedFiles` empty in the caller; cleanup is skipped. `uploads.ts:47-63`; `route.ts:73-76,109-112` — confirmed source defect.
- Settings are upserted one by one without a transaction, so a mid-loop failure produces partial settings. `actions.ts:158-170`.
- Inquiry deletion commits DB deletion before best-effort filesystem cleanup; failure leaves orphaned files and is silently ignored. `actions.ts:38-47`.
- Update/delete actions do not verify affected-row counts, so stale/forged numeric IDs may produce misleading success redirects.

### Logging/background work

Logging is unstructured `console.error/info`. There is no request correlation, log redaction policy, queue, retry, dead-letter handling, or scheduled job. Emails are awaited before the success response but failures do not roll back the inquiry.

## 11. Complete API Inventory

### Explicit HTTP endpoints

| Method | Endpoint | Purpose | Authentication | Authorization | Validation | Handler | Status |
|---|---|---|---|---|---|---|---|
| POST | `/api/inquiries?lang=bn|en` | Create inquiry and optional files; send notifications | Public | Rate limit + honeypot | Zod; file count/total bytes/extension; service exists/active | `src/app/api/inquiries/route.ts:15-143` | Implemented, not mutation-verified in audit |
| GET | `/api/admin/files/[id]` | Stream private inquiry file | Signed admin cookie | Any existing admin | Numeric ID; DB metadata; root containment; file existence | `src/app/api/admin/files/[id]/route.ts:12-44` | Unauthorized denial verified; successful stream unverified |

GET `/api/inquiries` returned 405, as expected. The frontend references no missing explicit API endpoint. The file endpoint is consumed by inquiry detail links. No orphan backend route was found.

### Inquiry API contract

- **Request:** multipart fields `lang`, honeypot `website`, `name`, `email`, `phone`, `contact_method`, `service`, `budget_range`, optional `deadline`, `description`, and repeated `files`.
- **Success:** `{ ok: true, ref: string }`; honeypot returns a fake reference without persistence.
- **Validation failure (400):** `{ ok: false, message, errors: Record<string,string> }`.
- **Rate limit (429):** `{ ok: false, message }`; server failure (500) has the same top-level error shape.
- **Entities:** `services`, `inquiries`, `inquiry_files`, `settings`.
- **Rules:** active service required unless `other`; 5 requests/10 minutes per derived IP; max 5 files; configured aggregate upload MB; selected extensions.

### Server-action operation inventory (12)

| Operation | Purpose | Enforcement | Evidence |
|---|---|---|---|
| `login` | Verify credentials and start session | Public; per-email limiter | `admin/login/page.tsx:10-29` |
| `logout` | Delete cookie | Protected layout UI | `admin/(panel)/layout.tsx:9-12` |
| `updateInquiry` / `deleteInquiry` | Triage or erase request | `requireAdmin` | `actions.ts:24-48` |
| `saveService` / `deleteService` | Service CRUD | `requireAdmin` + Zod | `actions.ts:51-85` |
| `saveTestimonial` / `deleteTestimonial` | Testimonial CRUD | `requireAdmin` + Zod | `actions.ts:88-121` |
| `saveFaq` / `deleteFaq` | FAQ CRUD | `requireAdmin` + Zod | `actions.ts:124-155` |
| `saveSettings` | Upsert allowed settings | `requireAdmin`; allowlist | `actions.ts:158-171` |
| `changePassword` | Verify current and update hash | `requireAdmin` + Zod | `actions.ts:173-182` |

These are internal Next server-action endpoints whose generated transport URLs are framework-managed, not stable public API contracts.

## 12. Database Architecture and ERD

### Runtime/schema status

The local PostgreSQL 17.10 database was queried inside a read-only transaction. Seven tables and 63 columns matched the code-defined schema. Counts were: 1 admin, 4 services, 4 testimonials, 6 FAQs, 0 settings, 0 inquiries, 0 inquiry files. Counts do not expose record values. **RUNTIME VERIFIED, High**.

```mermaid
erDiagram
    ADMINS {
      int id PK
      text name
      text email UK
      text password_hash
      timestamptz created_at
    }
    SERVICES {
      int id PK
      text title
      text summary_bn
      text summary_en
      text_array features_bn
      text_array features_en
      int starting_price
      text icon
      int sort_order
      boolean is_active
      timestamptz created_at
      timestamptz updated_at
    }
    TESTIMONIALS {
      int id PK
      text name
      text role_bn
      text role_en
      text content_bn
      text content_en
      smallint rating
      int sort_order
      boolean is_active
      timestamptz created_at
      timestamptz updated_at
    }
    FAQS {
      int id PK
      text question_bn
      text question_en
      text answer_bn
      text answer_en
      int sort_order
      boolean is_active
      timestamptz created_at
      timestamptz updated_at
    }
    SETTINGS {
      text key PK
      text value
    }
    INQUIRIES {
      int id PK
      text ref_code UK
      text name
      text email
      text phone
      text contact_method
      int service_id FK
      text service_title
      text budget_range
      date deadline
      text description
      text lang
      text status
      text admin_note
      text ip_address
      timestamptz created_at
      timestamptz updated_at
    }
    INQUIRY_FILES {
      int id PK
      int inquiry_id FK
      text original_name
      text stored_name
      text mime_type
      bigint size_bytes
      timestamptz created_at
    }
    SERVICES o|--o{ INQUIRIES : "service_id; ON DELETE SET NULL"
    INQUIRIES ||--o{ INQUIRY_FILES : "ON DELETE CASCADE"
```

### Constraints and indexes

- PKs on all tables; unique `admins.email` and `inquiries.ref_code`.
- Checks only for testimonial rating and inquiry status.
- Indexes: inquiry `(status, created_at DESC)`, inquiry `(created_at DESC)`, and file `(inquiry_id)` plus PK/unique indexes. `db/schema.sql:140-142`.
- Service deletion safely nulls FK while preserving `service_title` snapshot. `db/schema.sql:66-67`.

### Data-architecture gaps

- No DB checks for contact method, budget band, language, service icon, nonnegative price/size/sort order, required bilingual content pairing, or sensible deadline.
- `ref_code` is nullable even though every normal application-created inquiry later receives one.
- No unique constraint on `inquiry_files.stored_name`.
- `updated_at` has defaults but no trigger; correctness depends on application queries.
- Settings use an unconstrained key/value table; application allowlisting protects the current admin UI, but DB permits arbitrary keys.
- No soft delete, archival, retention timestamp, assignment, quote, or audit history.
- No formal migration ledger/version table. The mutable schema includes an inline v1 upgrade block. `db/schema.sql:90-138`.

## 13. Authentication and Authorization

### Flow

Passwords are salted scrypt hashes (`N=16384`, `r=8`, `p=1`, 64-byte output). Login performs a parameterized email lookup and constant-time hash comparison. A seven-day stateless token contains admin ID/expiry and is HMAC-SHA256 signed. Cookie flags are `HttpOnly`, `SameSite=Lax`, path `/`, and `Secure` in production unless explicitly disabled. `password.ts:3-19`; `session.ts:3-45`; `auth.ts:8-20`.

### Role/permission matrix

| Role | Resource | Action | Frontend restriction | Backend enforcement | Status |
|---|---|---|---|---|---|
| Visitor | Public landing/content | Read | Public | None required | Verified |
| Visitor | Inquiry | Create | Public form | Validation/rate limit/honeypot | Implemented, unverified mutation |
| Visitor | Admin pages | Read | No nav | Protected layout redirect | Verified denial |
| Visitor | Private files | Read | No link | `getCurrentAdmin`; 401 | Verified denial |
| Admin | Dashboard/inquiries | Read | Admin nav | Protected parent layout | Source verified |
| Admin | Inquiry | Update/delete/download | Admin forms/links | Every action/route checks admin | Source verified |
| Admin | Services/testimonials/FAQs/settings | CRUD/update | Admin forms | Every server action checks admin | Source verified |
| Admin | Own password | Change | Settings form | Current-password verification | Source verified |

All admins have identical global authority. There is no resource ownership, least-privilege role, account disable flag, MFA, invitation, registration, reset, email verification, session inventory, device management, or audit trail.

### Material auth concern

Changing a password updates only `admins.password_hash`; previously issued stateless tokens have no password-version/session identifier and remain valid until expiry (up to seven days). `actions.ts:173-182`; `session.ts:21-42` — **confirmed, High confidence**.

## 14. Security Audit

### Positive controls

- Parameterized SQL for all user-derived values; the only SQL interpolation is code-controlled table names, numeric page constants, and generated placeholder numbers. **No confirmed SQL injection found.**
- React escaping plus explicit HTML escaping for mail content; the only `dangerouslySetInnerHTML` uses a source-controlled theme boot script. `layout.tsx:36-43`; `mail.ts:40-46`.
- HMAC timing-safe comparison and scrypt password hashing.
- Private upload directory, random stored names, root-containment check, forced attachment download, `nosniff`.
- Baseline headers: `X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options`; admin `noindex`. Runtime verified.

### Security findings

| ID | Finding and evidence | Impact | Severity | Confidence | Recommendation |
|---|---|---|---|---|---|
| SEC-01 | `npm audit --omit=dev` reported high-severity advisories in direct dependencies Nodemailer 7.0.13 and Zod 3.25.76. `package.json:21,25`; lockfile | Known DoS/injection/content-resolution risks depending on reachable code paths | **HIGH** | High | Assess advisory applicability, test supported major upgrades, pin remediated versions. |
| SEC-02 | `request.formData()` parses the multipart body before application size checks, and accepted files are copied fully with `arrayBuffer()`. `route.ts:26-29`; `uploads.ts:31-40,55` | Oversized/concurrent requests can exhaust memory before configured aggregate limit applies | **HIGH** | Medium (framework/proxy limits may reduce risk) | Enforce body limits at reverse proxy/framework, stream uploads, reject early, add concurrency controls. |
| SEC-03 | Password change cannot revoke stateless cookies. `session.ts:21-42`; `actions.ts:181-182` | Stolen session remains usable for up to 7 days after password rotation | **HIGH** | High | Add session store or token/password version and revoke all sessions on password/security changes. |
| SEC-04 | All SSL-enabled DB connections set `rejectUnauthorized:false`. `db.ts:10-14`; all three scripts | Database TLS identity is not verified; MITM exposure in untrusted networks | **MEDIUM** | High | Support CA verification and secure provider-specific SSL configuration. |
| SEC-05 | Rate limiting trusts first `X-Forwarded-For`, is process-local, resets on restart, and login is keyed only by email. `rate-limit.ts:1-22`; login/API callers | Header spoofing or multi-instance/restart bypass; credential stuffing can rotate emails/IPs | **MEDIUM** | High | Normalize trusted proxy chain; use shared store; combine account/IP/device limits. |
| SEC-06 | Upload validation checks extension/count/aggregate size only, not file signature/content or malware. `uploads.ts:31-40`; allowed archives/scripts in `options.ts:49-56` | An admin may download malicious or mislabeled content | **MEDIUM** | High | MIME/magic-byte validation, malware scan/quarantine, archive policy, safe preview prohibition. |
| SEC-07 | No CSP, HSTS, or Permissions-Policy is set by app; runtime headers confirm absence. `next.config.mjs:6-20` | Reduced defense in depth against XSS, downgrade, and browser-feature abuse | **MEDIUM** | High | Add tested CSP and Permissions-Policy; set HSTS at HTTPS edge after domain readiness. |
| CFG-01 | Admin-editable social URLs are rendered directly as `href` with no scheme allowlist. `settings.ts:47-49`; `Footer.tsx:82-97` | A malicious/compromised admin could publish unsafe schemes | **LOW** | High | Validate/normalize `https:` URLs server-side. |
| AUTH-01 | No MFA, reset, account disable, login audit, session inventory, or role segregation. | Greater operational impact of credential compromise | **INFORMATIONAL** | High | Confirm threat model; add controls proportionate to data sensitivity. |

No destructive exploitation was performed. CSRF was not proven vulnerable: cookies are SameSite=Lax and Next server actions provide framework-level origin protections, but this should be explicitly integration-tested after deployment topology is known.

## 15. Hardcoded Content and Configuration

| Category | Examples | Classification | Evidence/assessment |
|---|---|---|---|
| Fixed workflow enums | Three inquiry statuses, budget bands, contact methods, icons | Legitimate code-level/business constants pending stakeholder confirmation | `options.ts:6-34` |
| Security invariants | 7-day session, scrypt parameters, rate limits | Security-critical code constants | `session.ts:5`; `password.ts:5-7`; route/login |
| Upload policy | Five files and extension allowlist | Business/security configuration currently code-controlled | `options.ts:47-56` |
| Environment config | DB, session, cookie, SMTP, site URL, upload directory/size | Correctly environment-dependent | `.env.example:6-42` |
| CMS-managed content | Services, reviews, FAQs, contacts/social/about/stats | Appropriate DB/admin control | schema and settings actions |
| Source-managed content | Hero/process/quality promises/form/nav/email dictionary | Content that may require CMS or approved release workflow | `i18n.ts` |
| Sample/dev content | Four sample reviews, example contacts, 150+/5+/20+ claims | Temporary; must not ship as real claims | `seed-data.mjs:84-118`; `settings.ts:14-74` |
| Branding/assets | Name, logo paths, OG image, colors | Legitimate brand constants | public assets; metadata/components/CSS |
| Locale/timezone | `Asia/Dhaka`, BDT formatting | Domain-specific constant | `format.ts:38-47`; `options.ts:6-13` |

Runtime checks confirmed sample reviews and example contact placeholders are currently rendered because `settings` has zero rows. This is a launch blocker for credibility, not a code defect.

## 16. Business Workflows and Data Flow

### Inquiry submission

```mermaid
flowchart TD
    A[Visitor completes bilingual form] --> B[POST multipart /api/inquiries]
    B --> C{Rate limit and honeypot}
    C -->|blocked| D[429 or fake bot success]
    C -->|continue| E[Parse + validate fields/files]
    E -->|invalid| F[400 localized errors]
    E -->|valid| G[Resolve active service]
    G --> H[Write files to private disk]
    H --> I[DB transaction: inquiry + ref + file metadata]
    I -->|fail| J[500 + best-effort cleanup]
    I -->|success| K[Attempt admin/client emails]
    K --> L[Return reference code]
```

- Success means DB persistence completed; email success is not required.
- Failure gap: partial filesystem writes may remain if `saveUploads` itself throws before returning.
- Runtime status: frontend/route/DB are implemented; no audit submission was made.

### Admin triage

```mermaid
flowchart LR
    L[Admin login] --> S[Signed 7-day cookie]
    S --> D[Dashboard/list/search/filter]
    D --> Q[Inquiry detail]
    Q --> N[Update pending/in_review/completed + note]
    Q --> F[Download private attachments]
    Q --> X[Delete DB row, cascade metadata, best-effort delete folder]
```

There is no assignment, reminder, customer messaging inside the application, quote approval, payment, delivery, or reopening state.

### Content publishing

Admin CRUD → validation → PostgreSQL → `revalidatePath('/')` and `/en` → next public request renders active content with translation fallback. Settings save is sequential, not transactional.

### Email flow

After inquiry commit, the system builds escaped HTML/text, then uses `Promise.allSettled` for the organization notification and client auto-reply. Empty SMTP configuration logs full mail bodies to server console. `mail.ts:23-37`; `route.ts:115-141`. Real delivery, retries, bounce handling, and deliverability are absent/unverified.

## 17. Admin Panel Assessment

Administrators can actually control:

- Inquiry status/internal note and permanent deletion.
- Service name, bilingual summary/features, price, icon, order, visibility, and deletion.
- Testimonial name, bilingual role/content, rating, order, visibility, deletion.
- FAQ bilingual question/answer, order, visibility, deletion.
- Contact details, social URLs, response promise, about copy, three statistics.
- Their own password.

Dashboard counts, latest requests, search, filtering and pagination are implemented. Private downloads are linked from inquiry detail.

Not available:

- Admin/user/role management, account disable, MFA, password reset.
- Lead assignment/ownership, tags, follow-up dates, comments/history, bulk actions, export, reporting, notifications inbox.
- Audit/activity log, soft delete/trash, retention automation.
- Editing most i18n marketing copy, budget bands, statuses, upload policy, branding, mail templates, SEO metadata.

No visually present admin control was found that clearly lacks a backend action. Mutation functionality remains runtime-unverified in this audit.

## 18. Code Quality and Technical Debt

### Strengths

- Strict TypeScript and compact domain types.
- Centralized option lists, validation, i18n, settings definitions, formatting, password/session logic.
- Good comments around non-obvious localization, dates, upload names, and progressive motion.
- Parameterized SQL and a reusable transaction helper.
- Clean public/admin component separation.

### Technical debt register

| ID | Debt | Evidence | Priority |
|---|---|---|---|
| ARCH-01 | Persistence/domain logic is distributed through pages/actions/routes | SQL inventory across `src/app` and `src/lib` | P3 |
| BE-01 | Partial upload failure can orphan files | `uploads.ts:47-63`; `route.ts:73-76,109-112` | P1 |
| BE-02 | Mutation actions ignore affected-row counts | `actions.ts:24-155` | P2 |
| DB-01 | Settings multi-key update is non-transactional | `actions.ts:158-170` | P1 |
| DB-02 | Mutable schema script has no migration ledger | `scripts/migrate.mjs:19-28`; `db/schema.sql` | P2 |
| QA-01 | No unit/integration/E2E tests or test dependencies | manifest and inventory | P1 |
| QA-02 | No lint command/config; generated lint-disable comments exist | `package.json:6-14`; component comments | P2 |
| DEP-01 | `npm ls` reports two extraneous optional image packages | runtime dependency check | P3 |
| DOC-01 | README says broad browser/DB testing occurred, then says install/build could not run in that environment | `README.md:291-310` | P2 |
| DOC-02 | Layout comment references nonexistent `src/components/site/metadata.ts` | `layout.tsx:22` | P4 |

No TODO/FIXME/HACK markers were found. No confirmed dead application module or unused direct runtime dependency was established, although full static unused-export analysis was not available.

## 19. Performance and Scalability

### Source-based observations

- Public rendering performs four concurrent DB reads per request and is forced dynamic. At scale, it lacks caching/revalidation. `data.ts:27-42`; page route flags.
- The DB pool is capped at 10 connections per Node process. `db.ts:8-14`.
- Admin layout performs a pending-count query on every protected page; pages then issue their own queries.
- Inquiry list uses pagination and useful indexes; file counts use a correlated subquery, mitigated by `inquiry_files(inquiry_id)`. `inquiries/page.tsx:46-58`; schema index.
- Dashboard aggregates the entire inquiry table and loads only eight recent records; appropriate for modest scale.
- Upload handling buffers each file, and body parsing precedes limits—primary memory/concurrency risk.
- Email delivery adds SMTP latency to inquiry response and has no queue/retry.
- Process-local limiter and local storage prevent correct horizontal scaling.
- Production build passed but Turbopack warned three times that dynamic filesystem access in `uploads.ts` causes tracing of the whole project, potentially increasing deployment output and exposing unnecessary source files inside server artifacts. This is build evidence, not a measured production failure.

### Measured evidence

No load, latency, memory, query-plan, Web Vitals, accessibility, bundle-analyzer, or concurrency benchmark was run. HTTP status checks are not performance tests. No performance number is claimed.

## 20. Dependencies and External Integrations

### Dependency condition

- `npm audit --omit=dev`: 2 high-severity vulnerable direct packages, 0 critical.
- `npm ls --depth=0`: expected direct packages resolved, but command reports extraneous `@emnapi/runtime@1.11.3` and `@img/sharp-wasm32@0.35.5`.
- Manifest uses caret ranges, while lockfile provides reproducibility.
- `@types/nodemailer` major 6 accompanies Nodemailer 7; typecheck passes, but version alignment should be reviewed during upgrade.

### External services

| Integration | Implementation | Current verification | Concern |
|---|---|---|---|
| PostgreSQL | Direct `pg` pool/scripts | Local schema/runtime verified | SSL verification disabled when enabled; no migration ledger |
| SMTP | Nodemailer host/port/TLS/auth | Development console path only; real SMTP unverified | Vulnerable version, no retry/queue/delivery status |
| Google Fonts | Next font build integration | Production build succeeded in current environment | Build depends on font acquisition/cache behavior |
| WhatsApp | `wa.me` links | Source only | Depends on valid configured number |
| Telegram | `t.me` link | Source only | Username not server-validated |
| Social links | Admin-configured external URLs | Source only | Scheme validation absent |
| Filesystem | Private upload directory | Code/build only; no uploaded file in runtime DB | Backup/shared-storage responsibility |

No payment, SMS, analytics, object-storage, CAPTCHA, CDN, error tracking, or queue integration exists.

## 21. Testing and Verification Results

| Verification | Command/check | Result | Passed | Failed | Skipped | Observations |
|---|---|---:|---:|---:|---:|---|
| Dependency install | `npm install` (before audit directive) | Completed | 1 | 0 | 0 | Reported 2 high advisories |
| Type check | `npm run typecheck` (before audit directive) | Exit 0 | 1 | 0 | 0 | No diagnostic output |
| Production build | `npm run build` (before audit directive) | Exit 0 | 1 | 0 | 0 | 3 dynamic-filesystem tracing warnings |
| Public routes | GET `/`, `/en` | 200/200 | 2 | 0 | 0 | DB-backed HTML and form present |
| Admin protection | GET `/admin`, `/admin/services` signed out | 307 to login | 2 | 0 | 0 | Protected layout enforced |
| Login page | GET `/admin/login` | 200 | 1 | 0 | 0 | Credential submission deliberately skipped |
| API method boundary | GET `/api/inquiries` | 405 | 1 | 0 | 0 | Only POST exported |
| File authorization | GET `/api/admin/files/1` signed out | 401 | 1 | 0 | 0 | Successful download skipped; no file row |
| SEO/static | GET sitemap/robots | 200/200 | 2 | 0 | 0 | Correct content types |
| Security headers | Header inspection | Baseline present | 3 headers | 3 absent | 0 | CSP/HSTS/Permissions absent |
| DB metadata | Read-only `psql` catalog/count queries | Passed | 1 | 0 | 0 | 7 tables, 63 columns; no record values exposed |
| Dependency tree | `npm ls --depth=0` | Non-clean | 0 | 1 | 0 | Two extraneous packages |
| Unit tests | No command/framework | Not available | 0 | 0 | 1 | No test files/dependencies |
| Integration/E2E/security/a11y | No suites | Not available | 0 | 0 | 4 | README claims are documentation only |
| Real SMTP | Not invoked | Not verified | 0 | 0 | 1 | Would contact external service |

No migration, seed, form submission, admin mutation, password change, email send, or destructive path was executed during the audit.

## 22. Environment and Deployment

### Environment variables (names and purpose only)

| Variable | Purpose |
|---|---|
| `SITE_URL` | Canonical/public URL and email/admin links |
| `DATABASE_URL`, `DATABASE_SSL` | PostgreSQL connection and TLS toggle |
| `SESSION_SECRET` | HMAC signing secret (minimum 32 characters) |
| `COOKIE_SECURE` | Production HTTPS cookie override |
| `ADMIN_NAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Initial/reset admin script inputs |
| `UPLOAD_DIR`, `MAX_UPLOAD_MB` | Private storage path and aggregate inquiry upload limit |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS` | SMTP transport |
| `MAIL_FROM`, `NOTIFY_EMAIL` | Sender and internal recipient |

### Setup reproducibility

The README accurately describes Node/PostgreSQL prerequisites and npm/setup/start flow. In this environment, install, schema setup (before this audit), typecheck, build, and dev runtime succeeded. Another developer still needs a database/user and secrets; no containerized one-command environment exists.

### Production posture

- README provides Ubuntu, PostgreSQL, Nginx, PM2, Certbot, update, and manual backup guidance. `README.md:143-212`.
- No Docker/Compose, CI workflow, deployment manifest, infrastructure-as-code, health endpoint, readiness check, metrics, tracing, error tracking, structured logging, log rotation, automated backup job, restore test, or rollback procedure exists.
- Uploads require persistent disk; README correctly warns against serverless ephemeral storage. `README.md:196-198`.
- No separate production environment schema/validation ensures required variables or prevents placeholder content.
- Build artifacts include dynamic filesystem tracing warnings that should be resolved before deployment packaging.

## 23. Consolidated Bug and Issue Register

| Issue ID | Category | Severity | Module | Description | Evidence | Impact | Confidence | Recommendation |
|---|---|---|---|---|---|---|---|---|
| SEC-01 | Security/dependency | HIGH | Dependencies | Direct Nodemailer/Zod versions have high audit advisories | manifest, lock, audit output | Known vulnerability exposure | High | Tested supported upgrades |
| SEC-02 | Security/performance | HIGH | Inquiry API | Body parsed/files buffered before effective app limit | `route.ts:26-29`; `uploads.ts:55` | Memory exhaustion/DoS | Medium | Edge limits + streaming |
| SEC-03 | Authentication | HIGH | Session | Password change does not revoke tokens | `session.ts:21-42`; `actions.ts:181` | Persistent stolen session | High | Versioned/server sessions |
| SEC-04 | Security/config | MEDIUM | Database | TLS certificate verification disabled | `db.ts:12`; scripts | MITM risk | High | Verify CA/cert |
| SEC-05 | Security | MEDIUM | Rate limiting | Spoofable/process-local limiter | `rate-limit.ts:1-22` | Bypass/uneven enforcement | High | Trusted proxy + shared limiter |
| SEC-06 | Security | MEDIUM | Upload | Extension-only validation; archives/scripts allowed | `uploads.ts:31-40`; `options.ts:49-56` | Malicious admin download | High | Signature scan/quarantine |
| SEC-07 | Security | MEDIUM | HTTP | CSP/HSTS/Permissions absent | `next.config.mjs:6-20`; runtime | Reduced defense in depth | High | Add edge/app policies |
| BE-01 | Backend | MEDIUM | Upload | Partial write failure can orphan folder/files | `uploads.ts:47-63`; `route.ts:73-112` | Disk/data drift | High | Cleanup within save or staging |
| DB-01 | Database | MEDIUM | Schema | Domain invariants mostly app-only | `schema.sql:59-77`; options | Invalid data via alternate writer | High | Add selected checks |
| DB-02 | Database | MEDIUM | Settings | Multi-key save lacks transaction | `actions.ts:158-170` | Partial configuration | High | One transaction/batch upsert |
| DEVOPS-01 | QA/DevOps | MEDIUM | Whole system | No automated tests or CI | manifest/inventory | Regression risk | High | CI quality gates and suites |
| DEVOPS-02 | DevOps | MEDIUM | Storage | Local disk/process state prevents horizontal/serverless reliability | uploads/rate-limit; README | Scaling/data-loss risk | High | Shared object store/limiter |
| PERF-01 | Performance/deploy | MEDIUM | Build | Dynamic FS access traces whole project | build warnings; `uploads.ts:8,49,69` | Larger/leakier server artifact | High | Statically scope/ignore intentionally |
| BE-02 | Backend | LOW | Admin actions | No affected-row verification | `actions.ts:24-155` | Misleading success/stale IDs | High | Check result and 404/conflict |
| DB-03 | Database | LOW | Migration | No ordered migration history/version ledger | migration/schema files | Upgrade/rollback ambiguity | High | Adopt migration tooling/ledger |
| AUTH-02 | Authorization | LOW | Admin | All admins have full global authority | auth type and actions | No least privilege | High | Confirm roles; design RBAC if needed |
| CFG-01 | Configuration | LOW | Footer settings | Social URL schemes not validated | `settings.ts:47-49`; `Footer.tsx:87` | Unsafe links by trusted admin | High | `https:` allowlist |
| QA-01 | QA | LOW | Tooling | No lint command/config | `package.json:6-14` | Style/static defects escape | High | Add compatible linter |
| DEP-01 | Dependency hygiene | LOW | Install | Two extraneous packages in `node_modules` | `npm ls` | Non-clean reproducibility signal | High | Clean install/investigate npm optional deps |
| DOC-01 | Documentation | LOW | README | Broad test claims coexist with “install/build not run” caveat | `README.md:291-310` | Handover confidence ambiguity | High | Date/environment-specific test matrix |
| BIZ-01 | Business/content | INFORMATIONAL | Public content | Sample reviews/stats/example contacts are live defaults | seed/settings + runtime HTML | Credibility/legal marketing risk | High | Replace/approve before launch |
| DEVOPS-03 | Operations | INFORMATIONAL | Whole system | No health, monitoring, automated backup/restore evidence | inventory; README manual note | Slow incident detection/recovery | High | Define SLO/RPO/RTO and automate |
| AUTH-01 | Authentication | INFORMATIONAL | Admin | No MFA/reset/disable/session inventory/login audit | auth/routes inventory | Limited account lifecycle | High | Confirm requirements/threat model |
| ARCH-01 | Architecture | INFORMATIONAL | Backend | Direct SQL/business logic distributed across UI boundary files | SQL inventory | Future maintainability pressure | High | Introduce services/repos when complexity warrants |
| CFG-02 | Business config | INFORMATIONAL | Options/i18n | Statuses/budgets/policies and much marketing copy require code release | `options.ts`; `i18n.ts` | Admin autonomy limited | High | Decide intentionally which belongs in CMS |

Totals: **0 Critical, 3 High, 10 Medium, 7 Low, 5 Informational = 25**.

## 24. Project Completion and Maturity Assessment

Scale: 0 not implemented; 1 scaffold; 2 partial; 3 substantial with gaps; 4 functionally implemented/substantially verified; 5 production-ready with supporting evidence.

| Area | Existing implementation | Verified functionality | Missing work | Maturity | Confidence |
|---|---|---|---|---:|---|
| Frontend | Full bilingual funnel and responsive/admin UI | Public routes/server HTML | Independent browser/a11y/regression tests | 4 | High |
| Backend | Route handlers/actions/direct SQL | Read paths and access denial | Mutation/error-path tests, layering | 3 | High |
| Database | 7-table schema, indexes, upgrade block | Runtime schema matches | More constraints, migration ledger, restore test | 4 | High |
| API integration | Inquiry POST and private file GET | Method/auth boundaries | Successful inquiry/file E2E in audit | 3 | High |
| Authentication | Login/logout/HMAC/scrypt/change password | Guards/login page | Revocation, MFA/reset/audit | 3 | High |
| Authorization | Single admin role, server checks | Signed-out denial | RBAC/ownership if required | 3 | High |
| Business workflows | Lead capture and admin triage | Read/display portions | Quote/payment/delivery requirements unknown | 3 | Medium |
| Admin panel | Dashboard and CMS/inquiry controls | Protection only | Mutation verification, operational features | 3 | High |
| Security | Several good baseline controls | Headers/access checks | High/medium findings | 2 | High |
| Testing | README claims manual tests | Typecheck/build/basic HTTP/DB | Automated suites/CI | 1 | High |
| Deployment | Detailed VPS guide | Local build/runtime | CI/CD, health, observability, backups | 2 | High |
| Documentation | Extensive README and comments | Setup aligns locally | Git history, decision records, precise test matrix | 3 | High |

No overall completion percentage is defensible because the original approved scope and acceptance criteria are unavailable.

## 25. Existing Code Reusability Assessment

| Component/module | Recommendation | Reasoning/dependencies/risks |
|---|---|---|
| Bilingual presentation components/i18n | Preserve with minor improvements | Clear separation and fallbacks; source-managed copy may outgrow file |
| DB schema core entities | Extend | Appropriate lead-funnel model; add constraints/migrations/audit requirements |
| `db.ts` transaction/pool wrapper | Preserve with minor improvements | Compact and correct; add configuration validation/observability/TLS trust |
| Zod schemas | Preserve, upgrade carefully | Centralized validation; major dependency upgrade requires compatibility tests |
| Password hashing | Preserve | Salted scrypt and timing-safe compare are sound; consider async cost tuning |
| Stateless session implementation | Refactor/replace | Simple but lacks revocation/session lifecycle |
| Rate limiter | Replace for production scale | Explicitly process-local and trusts proxy header |
| Upload module | Refactor before sensitive production use | Good path containment/randomization; needs streaming, scanning, atomic cleanup/object store |
| Mail templates/generation | Preserve with dependency upgrade | Escaping and bilingual reply logic are useful; queue/retry and safe version needed |
| Admin CMS forms/actions | Extend, then layer as complexity grows | Functional compact design; transactions/result checks/audit history needed |
| Seed data | Preserve structure, replace content | Helpful bootstrap; sample reviews/claims cannot represent real evidence |
| README VPS instructions | Preserve and validate | Practical baseline; add automated ops and current test matrix |

## 26. Requirements Gaps

### Confirmed implementation gaps

- Automated tests/CI, dependency remediation, revocable sessions, robust upload boundary/scanning, transactional settings, health/monitoring, automated backups/restore verification.
- No privacy/terms/consent/retention implementation despite collection of personal data and arbitrary research files.
- No production-safe shared storage/rate limiting for multi-instance deployment.

### Potential missing business requirements

- Lead ownership/assignment, follow-up reminders, communication history, quotation and approval, project execution/delivery, invoices/payments, cancellation/reopen states, exports/reports.
- Client portal/status lookup and secure two-way document exchange.

### Unclear rules

- Meaning and permitted transitions of the three statuses.
- Whether deadline may be past, whether minimum budgets/prices are binding, and how “other” service is handled.
- Which languages are mandatory for each content item and who approves translations.
- Retention/deletion policy and whether hard deletion is acceptable.

### Unclear security/deployment requirements

- Data classification, compliance jurisdiction, residency, encryption-at-rest, malware scanning, MFA, audit logging, RPO/RTO, availability target, expected concurrency/volume, and chosen hosting topology.

## 27. Stakeholder Clarification Questions

Priority order:

1. What data sensitivity is expected in uploaded research files, and what compliance/privacy obligations apply?
2. May the current sample testimonials, numeric claims, and default contact details ever appear publicly, or must launch be blocked until replaced?
3. What is the approved end-to-end business lifecycle after an inquiry: qualification, quote, payment, execution, delivery, closure?
4. Who needs admin access, and do roles such as owner, sales, analyst, content editor, and read-only reviewer require different permissions?
5. What are the allowed status transitions, ownership rules, SLAs, reminders, and reopen/cancel behavior?
6. What retention/deletion schedule applies to inquiries, IP addresses, internal notes, emails, and files? Is hard delete sufficient?
7. Is a client portal or reference-code status lookup required?
8. Which content must be editable without deployment, including hero/process copy, SEO, budget bands, mail templates, and policies?
9. What hosting model, region, traffic, storage volume, file-size ceiling, and availability target are expected?
10. What RPO/RTO and backup-restore evidence are required?
11. Which SMTP provider/domain controls will be used, and are bounce/retry/delivery records required?
12. Are CAPTCHA/bot controls, MFA, SSO, audit logs, encryption at rest, and malware scanning mandatory?
13. Must admins manage other admin accounts and revoke sessions immediately?
14. Are starting prices and budget bands approved commercial values, and is tax/currency expansion expected?
15. Which analytics/consent/cookie policies, if any, are approved?

## 28. Preliminary Prioritized Recommendations

### P0 — Critical blockers

No confirmed Critical-severity code vulnerability was found. Before any public production launch, treat unapproved sample claims/contact details and unknown privacy/data-handling obligations as business launch blockers.

### P1 — High-priority stabilization

1. Resolve SEC-01 dependency advisories with compatibility and regression testing.
2. Enforce pre-parse upload limits at the edge, design streaming/quarantine/scanning, and fix partial-write cleanup.
3. Add session revocation/versioning; define MFA/account lifecycle requirements.
4. Correct DB TLS verification for hosted environments.
5. Add automated unit/integration/E2E/security smoke tests and CI; first cover auth guards, inquiry transaction/cleanup, admin actions, file authorization, and language fallback.
6. Make settings updates transactional and add targeted DB constraints.

### P2 — Core functional completion

1. Obtain stakeholder answers for workflow, roles, privacy, retention, content approval, and deployment.
2. Replace sample/public placeholder content and verify real SMTP in both languages.
3. Implement trusted shared rate limiting and production upload storage appropriate to topology.
4. Add health/readiness, structured logging, monitoring, automated backup, and restore drills.
5. Verify every admin mutation and inquiry/upload/email workflow in a disposable environment.

### P3 — Architecture and maintainability

1. Introduce ordered migrations and a version ledger.
2. Extract domain services/repositories when workflows expand; do not add abstraction solely for style.
3. Add linting, accessibility checks, dependency policy, and build-artifact checks.
4. Resolve dynamic filesystem tracing warning and document deployment packaging.

### P4 — Enhancements/optimization

- Consider public-content caching/revalidation, queue-based email, richer admin reporting, audit history, role segregation, client portal, and CMS expansion only after requirements approval.

Dependencies: privacy/threat-model/hosting decisions precede storage, auth, logging, and retention design; workflow/role answers precede schema/RBAC expansion; test coverage should precede major dependency/session/upload refactors.

## 29. Audit Limitations and Unverified Areas

- Git branch, commit hash, history, and diff are unavailable because the supplied directory has no `.git` metadata.
- No authoritative requirements specification, design files, production environment, CI history, issue tracker, or architecture decision records were supplied.
- No authenticated admin session or mutation workflow was exercised to avoid altering runtime data.
- No successful upload/download, actual inquiry creation, deletion, password change, content edit, or real SMTP delivery was performed.
- No external network integration was invoked other than npm metadata already used by dependency commands.
- README manual-test claims could not be independently reproduced and are classified DOCUMENTATION ONLY.
- No browser visual/responsive/accessibility automation, penetration test, load test, query-plan analysis, or production log review was performed.
- Local DB data is seeded/development state and is not evidence of production state.
- Binary image content was inventoried by path/size but not visually assessed.
- Framework-generated server-action transport and built-in CSRF behavior were not dynamically attacked.

Unexpected audit-command side effect: HTTP GET checks added ordinary development-server access logs only; read-only DB queries opened and closed sessions. No persistent application/data mutation occurred.

## 30. Independent Architect Handover Summary

### What the project is and does

A compact bilingual consultancy lead funnel/CMS. Visitors review research/data services and submit a structured request with optional files. The system stores a reference-coded inquiry, attempts two emails, and exposes the lead to a protected admin panel. Admins triage requests and manage public content/settings.

### Implemented and verified

- Bangla/English pages render from PostgreSQL.
- Local schema has seven expected entities.
- Admin routes redirect signed-out users; private file endpoint returns 401.
- Sitemap, robots and baseline headers work.
- TypeScript and production build pass; build has three filesystem-tracing warnings.

### Implemented but unverified

- Successful login/logout, all admin CRUD, password change, real inquiry persistence, upload/download success, filesystem deletion, real SMTP, theme/language interactive behavior, responsive/accessibility claims.

### Partial/broken/missing

- Upload safety/atomicity and production scaling are partial.
- Session lifecycle is partial; password changes do not revoke cookies.
- Email lacks verified delivery/retry/queue.
- Two vulnerable direct packages; DB TLS verification unsafe when SSL enabled.
- No automated tests/CI, migration ledger, audit log, monitoring/health, shared storage/rate limit, or automated recovery evidence.
- No client accounts, project execution, assignment, quote, payment, delivery, or reporting modules.

### Current architecture/database/workflows

Next.js 16 monolith with React 19, direct `pg` SQL, Zod, Nodemailer, HMAC cookies, scrypt hashes, local file storage. Entities: admins, services, testimonials, FAQs, settings, inquiries, inquiry files. Relationships: service optional-to-many inquiries with `SET NULL`; inquiry one-to-many files with cascade delete. Major flows are documented in sections 7 and 16.

### Critical risks and immediate priorities

No Critical finding; three High findings concern dependencies, upload memory exposure, and session revocation. Immediate work should also address DB TLS, rate limiting, upload scanning/cleanup, tests/CI, placeholder content, privacy/retention decisions, real SMTP, and operational readiness.

### Existing code worth preserving

Public component/i18n structure, schema core, DB transaction helper, validation schemas, scrypt implementation, mail template escaping, language fallback, parameterized SQL, and server-side admin checks.

### Most important unanswered questions

Data sensitivity/compliance, approved workflow/statuses, roles, retention, launch content, hosting topology, storage/traffic, RPO/RTO, MFA/audit requirements, and whether a client/project/payment layer belongs in scope.

### Key files for follow-up

- `README.md`
- `package.json` and `package-lock.json`
- `db/schema.sql`, `db/seed-data.mjs`
- `src/app/api/inquiries/route.ts`
- `src/app/api/admin/files/[id]/route.ts`
- `src/app/admin/actions.ts`
- `src/lib/auth.ts`, `session.ts`, `password.ts`, `rate-limit.ts`
- `src/lib/uploads.ts`, `mail.ts`, `validation.ts`, `data.ts`, `settings.ts`, `options.ts`
- `src/components/site/InquiryForm.tsx`
- Admin panel route files under `src/app/admin/(panel)`
- `next.config.mjs`, `.env.example`

## 31. Final Audit Conclusion

The R&B Project is not a mere scaffold: it is a coherent, substantially implemented lead-generation and content-management application with a sound small-system baseline. Its public read path, local schema, build, and key access-control boundaries are demonstrably operational. It is not yet supported by the evidence or controls required to call it production-ready. Mutation workflows need independent tests; high dependency/session/upload risks require stabilization; privacy and business workflow requirements remain unresolved; and production operations need CI, monitoring, durable storage/limits, and recovery evidence.

The recommended next step is independent stakeholder/architect review of this report, followed by an approved requirements and risk baseline. No fixes, redesign, roadmap execution, deployment, commit, or push was performed.

