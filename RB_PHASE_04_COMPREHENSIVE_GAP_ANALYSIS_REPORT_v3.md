# R&B OS Phase 04.04-R — Corrected Comprehensive Requirements-to-Code Gap Audit v3

**Status:** AUDIT CORRECTION COMPLETED WITH DOCUMENTED LIMITATIONS  
**Date:** 24 November 2026 (Asia/Dhaka)  
**Authority:** targeted audit correction only; no implementation authorization  
**Primary scope authority:** recovered Phase 03.12 consolidated baseline, subject to recorded provenance limitations  

Evidence labels: **SOURCE VERIFIED**, **RUNTIME VERIFIED**, **HISTORICAL EVIDENCE**, **DOCUMENTATION ONLY**, **CONFIRMED ABSENCE**, **NOT VERIFIED**, **EXTERNAL PREREQUISITE**, **OWNER DECISION REQUIRED**.

## Table of Contents

Sections 1–48 retain the mandatory Phase 04 structure: Executive Summary; Authorization; Source Reconciliation; Integrity Snapshot; Methodology; AS-IS; TO-BE; Traceability; 30 Modules; FR; NFR; Architecture; Frontend/UX; Hardcoding; Database Entities; Relationships/Migration; IAM; Guest/Communication; Meta/Marketing; CRM/Sales; Commercial; Research; Workforce/Quality; Portals; Finance; CMS/SEO; R2/Documents; Automation/AI/BI; Security/Privacy; Historical Issues; API Inventory; Workflows; Ownership; Testing; Operations; Reuse; Migration Risk; Master Gaps; Priority/Dependencies; Release 1; Acceptance; Decisions/Conflicts; Phase 05 Recommendations; Command Log; Limitations; Integrity Verification; Handover; Conclusion.

## 1. Executive Summary

This v3 corrects the independently reviewed defects in v2 without changing v1, v2, requirements, application, configuration, database or dependencies. All **30 modules**, **50 FR**, **30 NFR**, **25 BW**, **24 CR**, **28 CAD**, **40 AC**, and **20 OD** entries are accounted for once: **217 consolidated entries**. Module primary classifications are 16 `IMP-00`, 6 `IMP-01`, 6 `IMP-02`, and 2 `IMP-06`; none reaches `IMP-04` for the target capability.

Coverage totals: FR **14 partial / 36 absent**; NFR **12 partial / 16 absent / 2 not verified**; BW **2 partial / 23 absent**; CR **1 partial / 1 planning-conforming / 22 not implemented or non-conforming**; CAD **5 partial / 23 absent**. Forty non-duplicative canonical gaps remain: **9 P0, 25 P1, 4 P2, 2 P3**. Release 1 has **0/23 fully ready** and **23 launch blockers**; present partial behavior does not satisfy a mandatory capability.

Acceptance results are **0 verified pass, 6 partial, 31 not satisfied by confirmed absence/static non-conformance, 3 not verified or test-blocked**. The historical register is restored to its actual 25 IDs: **3 High, 10 Medium, 7 Low, 5 Informational**; 23 remain OPEN and two are NOT REVERIFIED (`SEC-01` advisory currency and `DEP-01` installed-tree condition).

## 2. Audit Authorization and Restrictions

Authorized: read-only inspection, safe local runtime observation already available, metadata/hash verification, and creation of this report. Prohibited and not performed: application/config/requirements edits, database writes, migration, seed, dependency change/install, Git operation, deployment, provider mutation, paid API call, mutation-based test, secret disclosure, Phase 05 design or remediation.

Canonical dictionaries restored exactly:

| IMP | Meaning | ACT | Meaning |
| --- | --- | --- | --- |
| IMP-00 | Not implemented | ACT-01 | Preserve as-is |
| IMP-01 | Scaffold or placeholder | ACT-02 | Preserve with improvements |
| IMP-02 | Partially implemented | ACT-03 | Extend existing implementation |
| IMP-03 | Implemented, runtime unverified | ACT-04 | Refactor |
| IMP-04 | Functionally verified | ACT-05 | Replace |
| IMP-05 | Production readiness verified | ACT-06 | Build new |
| IMP-06 | Implemented but incompatible with the target | ACT-07 | Migrate existing data |
| IMP-07 | Unable to determine | ACT-08 | Retire after dependency verification |
| IMP-08 | Not applicable, with justification | ACT-09 | Defer to an approved future release |
|  |  | ACT-10 | Requires business clarification |

Each module has one primary IMP classification for counting; capability-level secondary states are explanatory only. Gap recommendations use separate primary/secondary ACT fields.

## 3. Source Reconciliation Register

All ten `RB_REQUIREMENTS_BASELINE/` files were read; nine content hashes match manifest values and manifest SHA-256 is `9098ddeefcaaeb346d5b8fb2c971515dd1f9747a0d64cde7a211dd4838601358`. Coverage is 30 modules plus 217 consolidated entries with no empty requirement descriptions. The package uses `CAD-01–28`; `CAD-001–028` in prompts is a notation mismatch only. AC IDs are recovery packaging IDs. Phase 03.01–03.11 and ADR-001–222 are not fully available.

Mandatory sources read: original audit, blocked v1, v2, all ten baseline files, original Phase 04 prompt, resume prompt, correction prompt, legacy BRD and SRS. Legacy documents are available at the parent workspace and are historical references, not current scope authority. Source gate: **PASS WITH DOCUMENTED LIMITATIONS**.

## 4. Repository and Integrity Snapshot

Fresh deterministic pre-audit scope: recursively include every repository file except `node_modules/**`, `.next/**`, `storage/**`, and the not-yet-created v3 report; sort repository-relative forward-slash paths ordinally; hash each file SHA-256; hash UTF-8 LF lines `path<TAB>lowercase-hash`. Result: **99 files**, aggregate `989e91928324a52fc62284f0ebd65c97b0713c753ad22a975c3159569ce37028`. Unlike v2, `.env`, `AGENTS.md`, generated TypeScript state, all reports, and all requirements are included. `.env` was hashed without displaying content: `999dd2e386ee688f8b9873ab894396cbe6c4446d5f4cea87007829fcdeb22f0d`.

Key source hashes: original audit `2fa17ef13f9d4e027a5edbc03dc6b646552ead68f36d6c2c5fde4846ce2c1ac7`; v1 `13bd35d7903e708462f67cdb8e828d6565c05ab9adf71d0c5c18c1e9eed107fc`; v2 `56a61b9fde55da8fa37968838c53ace370925ff1db75cea7b28ea517de48f4ef`. No `.git` directory exists. Integrity claims apply only to this defined scope.

## 5. Audit Methodology

1. Establish identical pre/post protected manifest and source hashes.
2. Read authoritative sources completely; distinguish current baseline, historical source and prompts.
3. Reconcile each register ID, one time only, against routes, actions, schema, runtime observations and absence searches.
4. Use one primary IMP and exact ACT/HC dictionaries; separate priority, security severity and confidence.
5. Restore historical issue IDs/meanings; do not reinterpret test absence as executed failure.
6. Reconcile R0–R5 and minimum/full release separately, especially finance.
7. Preserve code/data; create only this report; repeat identical integrity hash post-write excluding this report.

Absence search scope: `src/app/**`, `src/components/**`, `src/lib/**`, `db/**`, `scripts/**`, manifests/config/README, route/action/schema symbols and keywords for identity, guest, Meta/webhook, CRM/opportunity, quotation/order, research, ledger/invoice/payment, outbox/jobs, AI/KB, consent/audit and R2. Vendor/build/runtime-storage directories were excluded.

## 6. Current AS-IS System Architecture

Next.js App Router modular-looking monolith; React UI; server components/actions and two route handlers; direct `pg` SQL to PostgreSQL; signed stateless admin cookie; local filesystem uploads; synchronous Nodemailer; process-local rate limiter. Seven tables: `admins`, `services`, `testimonials`, `faqs`, `settings`, `inquiries`, `inquiry_files`. The already-running local app returned 200 for `/` and `/en`, 307 for signed-out protected admin routes, 405 for GET `/api/inquiries`, 401 for unauthenticated file GET, and 200 for sitemap/robots. No mutation was exercised.

## 7. Approved TO-BE Business Scope

Thirty modules span IAM, configuration, website/CMS/SEO, storage, integrations/marketing/attribution/forms, CRM/sales/communication, catalog/pricing/quotation/orders, projects/research/workforce/quality/portals, finance/billing/settlement, notification/automation/AI/BI and security/operations. Approved releases are immutable in this audit:

| Release | Approved meaning |
| --- | --- |
| R0 | Secure Platform Foundation |
| R1 | Customer Acquisition & Core Operations |
| R2 | Managed Research Operations |
| R3 | Advanced Business Management |
| R4 | Intelligent Business Automation |
| R5 | Scalable Intelligence & Expansion |

Financial integrity and a minimum balanced double-entry foundation begin before operational billing; advanced accounting belongs later. This resolves dependency interpretation, not the open accounting/tax/gateway policies.

## 8. Requirements Traceability Summary

| Register | Count | Current disposition |
| --- | ---: | --- |
| Modules | 30 | 16 IMP-00; 6 IMP-01; 6 IMP-02; 2 IMP-06 |
| FR | 50 | 14 partial; 36 absent |
| NFR | 30 | 12 partial; 16 absent; 2 not verified |
| BW | 25 | 2 partial; 23 absent |
| CR | 24 | 1 partial; 1 plan-only; 22 not implemented/non-conforming |
| CAD | 28 | 5 partial; 23 absent |
| AC | 40 | 6 partial; 31 not satisfied; 3 not verified/test-blocked |
| OD | 20 | 20 open |

`AC` and `OD` are included in the 217 total and are not counted again. Detailed individual rows follow in sections 10–12, 32, 33, 41 and 42.

## 9. Complete 30-Module Gap Assessment

| Module | Primary IMP | Current evidence | Gap(s) | Primary / secondary ACT |
| --- | --- | --- | --- | --- |
| RB-01 IAM | IMP-06 | Single admin login/stateless cookie | 0001–0002 | ACT-05 / ACT-07 |
| RB-02 Business Config | IMP-02 | Small key/value settings | 0003,0037 | ACT-03 / ACT-04 |
| RB-03 Public Website | IMP-02 | `/`, `/en` and DB landing lists | 0004 | ACT-03 / ACT-02 |
| RB-04 CMS/Builder | IMP-02 | Limited direct CRUD | 0005 | ACT-03 / ACT-04 |
| RB-05 SEO/Publishing | IMP-02 | metadata/sitemap/robots | 0006 | ACT-03 / ACT-02 |
| RB-06 Storage | IMP-06 | local files + guarded GET | 0007–0008 | ACT-05 / ACT-07 |
| RB-07 Integration | IMP-00 | no adapter/webhook framework | 0009 | ACT-06 / — |
| RB-08 Marketing | IMP-00 | no campaign/Meta domain | 0010 | ACT-06 / ACT-10 |
| RB-09 Attribution | IMP-00 | no touchpoint/conversion model | 0011 | ACT-06 / — |
| RB-10 Forms/Landing | IMP-01 | fixed inquiry form only | 0012 | ACT-06 / ACT-07 |
| RB-11 CRM | IMP-01 | inquiry/contact fields only | 0013,0038 | ACT-06 / ACT-07 |
| RB-12 Lead/Sales | IMP-01 | inquiry status triage only | 0014,0038 | ACT-06 / ACT-07 |
| RB-13 Communication | IMP-00 | no conversation/message domain | 0015 | ACT-06 / — |
| RB-14 Service Catalog | IMP-02 | service cards/CRUD | 0016 | ACT-03 / ACT-07 |
| RB-15 Pricing | IMP-01 | starting price/budget strings | 0017 | ACT-06 / ACT-10 |
| RB-16 Quotation | IMP-00 | absent | 0018 | ACT-06 / — |
| RB-17 Contracts/Orders | IMP-00 | absent | 0019 | ACT-06 / ACT-10 |
| RB-18 Projects | IMP-00 | absent | 0020 | ACT-06 / — |
| RB-19 Research Workflow | IMP-00 | absent | 0021 | ACT-06 / ACT-10 |
| RB-20 Workforce | IMP-00 | absent | 0022 | ACT-06 / ACT-10 |
| RB-21 Quality/Delivery | IMP-00 | absent | 0023 | ACT-06 / — |
| RB-22 Portals | IMP-00 | admin panel is not scoped portal | 0024 | ACT-06 / — |
| RB-23 Finance | IMP-00 | no ledger/accounts | 0025 | ACT-06 / ACT-10 |
| RB-24 Billing | IMP-00 | no invoice/payment/allocation | 0026 | ACT-06 / ACT-10 |
| RB-25 Settlement | IMP-00 | absent | 0027 | ACT-06 / ACT-10 |
| RB-26 Notification/SLA | IMP-01 | two synchronous emails | 0028 | ACT-06 / ACT-07 |
| RB-27 Automation | IMP-00 | absent | 0030 | ACT-09 / ACT-10 |
| RB-28 AI | IMP-00 | absent | 0031 | ACT-09 / ACT-10 |
| RB-29 BI | IMP-01 | basic inquiry counts | 0032 | ACT-06 / ACT-07 |
| RB-30 Security/Ops | IMP-02 | baseline headers/auth only | 0029,0033–0036 | ACT-03 / ACT-04 |

## 10. Functional Requirements Coverage

Status: P = partial/incompatible; A = confirmed absent. Evidence searches cover section 5; gap ownership follows sections 9 and 38.

| ID | Actual requirement | Status | Exact reference/evidence | Gap mapping |
| --- | --- | --- | --- | --- |
| FR-001 | Central identity, account lifecycle, login, recovery, MFA | P | Baseline 05:8; source/absence search | Canonical owner/gap in §9/§38 |
| FR-002 | Role, permission and record-level access | P | Baseline 05:9; source/absence search | Canonical owner/gap in §9/§38 |
| FR-003 | Guest identity and secure account conversion | A | Baseline 05:10; source/absence search | Canonical owner/gap in §9/§38 |
| FR-004 | Dynamic company, department and business settings | P | Baseline 05:11; source/absence search | Canonical owner/gap in §9/§38 |
| FR-005 | Bilingual public website | P | Baseline 05:12; source/absence search | Canonical owner/gap in §9/§38 |
| FR-006 | Dynamic pages, content, navigation and templates | P | Baseline 05:13; source/absence search | Canonical owner/gap in §9/§38 |
| FR-007 | Visual Builder, responsive layouts and publishing | A | Baseline 05:14; source/absence search | Canonical owner/gap in §9/§38 |
| FR-008 | Technical SEO and editorial SEO | P | Baseline 05:15; source/absence search | Canonical owner/gap in §9/§38 |
| FR-009 | Central R2 storage and PostgreSQL file records | P | Baseline 05:16; source/absence search | Canonical owner/gap in §9/§38 |
| FR-010 | File security, access, versioning and retention | P | Baseline 05:17; source/absence search | Canonical owner/gap in §9/§38 |
| FR-011 | Provider-independent integration framework | A | Baseline 05:18; source/absence search | Canonical owner/gap in §9/§38 |
| FR-012 | Facebook and Meta account connection | A | Baseline 05:19; source/absence search | Canonical owner/gap in §9/§38 |
| FR-013 | Lead Ads ingestion and campaign synchronization | A | Baseline 05:20; source/absence search | Canonical owner/gap in §9/§38 |
| FR-014 | Pixel, CAPI and conversion deduplication | A | Baseline 05:21; source/absence search | Canonical owner/gap in §9/§38 |
| FR-015 | Marketing attribution and campaign reporting | A | Baseline 05:22; source/absence search | Canonical owner/gap in §9/§38 |
| FR-016 | Dynamic forms and campaign landing pages | A | Baseline 05:23; source/absence search | Canonical owner/gap in §9/§38 |
| FR-017 | Contact and organization management | A | Baseline 05:24; source/absence search | Canonical owner/gap in §9/§38 |
| FR-018 | Customer relationships and Customer 360 | A | Baseline 05:25; source/absence search | Canonical owner/gap in §9/§38 |
| FR-019 | Lead inbox, qualification and assignment | P | Baseline 05:26; source/absence search | Canonical owner/gap in §9/§38 |
| FR-020 | Configurable sales pipelines and opportunities | A | Baseline 05:27; source/absence search | Canonical owner/gap in §9/§38 |
| FR-021 | Follow-ups, activities, notes and segmentation | A | Baseline 05:28; source/absence search | Canonical owner/gap in §9/§38 |
| FR-022 | Live messaging and central communication inbox | A | Baseline 05:29; source/absence search | Canonical owner/gap in §9/§38 |
| FR-023 | Agent assignment, presence and conversation history | A | Baseline 05:30; source/absence search | Canonical owner/gap in §9/§38 |
| FR-024 | Service catalog, packages, variants and add-ons | P | Baseline 05:31; source/absence search | Canonical owner/gap in §9/§38 |
| FR-025 | Pricing rules, rate cards and negotiated pricing | P | Baseline 05:32; source/absence search | Canonical owner/gap in §9/§38 |
| FR-026 | Cost estimation, discount and margin approval | A | Baseline 05:33; source/absence search | Canonical owner/gap in §9/§38 |
| FR-027 | Technical assessment and requirement collection | A | Baseline 05:34; source/absence search | Canonical owner/gap in §9/§38 |
| FR-028 | Quotation, proposal, versioning and acceptance | A | Baseline 05:35; source/absence search | Canonical owner/gap in §9/§38 |
| FR-029 | Contracts, orders and commercial amendments | A | Baseline 05:36; source/absence search | Canonical owner/gap in §9/§38 |
| FR-030 | Research project creation and lifecycle | A | Baseline 05:37; source/absence search | Canonical owner/gap in §9/§38 |
| FR-031 | Milestones, tasks and workflow templates | A | Baseline 05:38; source/absence search | Canonical owner/gap in §9/§38 |
| FR-032 | Researcher assignment and resource capacity | A | Baseline 05:39; source/absence search | Canonical owner/gap in §9/§38 |
| FR-033 | Dataset management and research reproducibility | A | Baseline 05:40; source/absence search | Canonical owner/gap in §9/§38 |
| FR-034 | Quality review, revisions and research integrity | A | Baseline 05:41; source/absence search | Canonical owner/gap in §9/§38 |
| FR-035 | Secure deliverable release and client acceptance | A | Baseline 05:42; source/absence search | Canonical owner/gap in §9/§38 |
| FR-036 | Client portal and self-service operations | A | Baseline 05:43; source/absence search | Canonical owner/gap in §9/§38 |
| FR-037 | Researcher portal and assigned work management | A | Baseline 05:44; source/absence search | Canonical owner/gap in §9/§38 |
| FR-038 | Financial accounts and double-entry accounting | A | Baseline 05:45; source/absence search | Canonical owner/gap in §9/§38 |
| FR-039 | Invoice, payment, allocation and reconciliation | A | Baseline 05:46; source/absence search | Canonical owner/gap in §9/§38 |
| FR-040 | Expenses, refunds and credit adjustments | A | Baseline 05:47; source/absence search | Canonical owner/gap in §9/§38 |
| FR-041 | Researcher compensation and settlement | A | Baseline 05:48; source/absence search | Canonical owner/gap in §9/§38 |
| FR-042 | Profitability, receivables and payables | A | Baseline 05:49; source/absence search | Canonical owner/gap in §9/§38 |
| FR-043 | Central notification and SLA escalation | P | Baseline 05:50; source/absence search | Canonical owner/gap in §9/§38 |
| FR-044 | Business events and durable background jobs | A | Baseline 05:51; source/absence search | Canonical owner/gap in §9/§38 |
| FR-045 | Visual automation and human approval | A | Baseline 05:52; source/absence search | Canonical owner/gap in §9/§38 |
| FR-046 | AI provider, model and prompt management | A | Baseline 05:53; source/absence search | Canonical owner/gap in §9/§38 |
| FR-047 | Knowledge base and AI-assisted operations | A | Baseline 05:54; source/absence search | Canonical owner/gap in §9/§38 |
| FR-048 | KPI registry, analytics and reporting | P | Baseline 05:55; source/absence search | Canonical owner/gap in §9/§38 |
| FR-049 | Privacy, consent, retention and audit | A | Baseline 05:56; source/absence search | Canonical owner/gap in §9/§38 |
| FR-050 | Backup, recovery, monitoring and system administration | P | Baseline 05:57; source/absence search | Canonical owner/gap in §9/§38 |

Totals: **14 P, 36 A**. Analogous fields do not make a target domain satisfied.

## 11. Non-Functional Requirements Coverage

Status: P = partial/static non-conformance; A = capability absent; N = not verified by required test.

| ID | Actual requirement | Status | Exact reference/evidence | Gap mapping |
| --- | --- | --- | --- | --- |
| NFR-001 | Security: Server-side authentication and authorization | P | Baseline 05:62; source/absence search | Canonical owner/gap in §9/§38 |
| NFR-002 | Session management: Revocable sessions and secure cookies | P | Baseline 05:63; source/absence search | Canonical owner/gap in §9/§38 |
| NFR-003 | Privacy: Data minimization and consent controls | A | Baseline 05:64; source/absence search | Canonical owner/gap in §9/§38 |
| NFR-004 | Encryption: Secure transport and protected sensitive data | P | Baseline 05:65; source/absence search | Canonical owner/gap in §9/§38 |
| NFR-005 | File security: Upload limits, validation and quarantine | P | Baseline 05:66; source/absence search | Canonical owner/gap in §9/§38 |
| NFR-006 | Data integrity: Database constraints and transactions | P | Baseline 05:67; source/absence search | Canonical owner/gap in §9/§38 |
| NFR-007 | Financial integrity: Balanced, traceable accounting records | A | Baseline 05:68; source/absence search | Canonical owner/gap in §9/§38 |
| NFR-008 | Reliability: Durable events and background jobs | A | Baseline 05:69; source/absence search | Canonical owner/gap in §9/§38 |
| NFR-009 | Idempotency: Safe duplicate request handling | A | Baseline 05:70; source/absence search | Canonical owner/gap in §9/§38 |
| NFR-010 | Performance: Efficient queries, caching and pagination | P | Baseline 05:71; source/absence search | Canonical owner/gap in §9/§38 |
| NFR-011 | Scalability: Horizontal application scaling readiness | A | Baseline 05:72; source/absence search | Canonical owner/gap in §9/§38 |
| NFR-012 | Availability: Monitoring and failure recovery | A | Baseline 05:73; source/absence search | Canonical owner/gap in §9/§38 |
| NFR-013 | Backup: Automated database and object recovery strategy | A | Baseline 05:74; source/absence search | Canonical owner/gap in §9/§38 |
| NFR-014 | Disaster recovery: Verified restore and recovery procedures | A | Baseline 05:75; source/absence search | Canonical owner/gap in §9/§38 |
| NFR-015 | Accessibility: WCAG 2.2 AA target for applicable interfaces | N | Baseline 05:76; source/absence search | Canonical owner/gap in §9/§38 |
| NFR-016 | Responsiveness: Desktop, tablet and mobile support | P | Baseline 05:77; source/absence search | Canonical owner/gap in §9/§38 |
| NFR-017 | Localization: Bangla and English support | P | Baseline 05:78; source/absence search | Canonical owner/gap in §9/§38 |
| NFR-018 | Maintainability: Modular code and documented boundaries | P | Baseline 05:79; source/absence search | Canonical owner/gap in §9/§38 |
| NFR-019 | Testability: Unit, integration and end-to-end tests | A | Baseline 05:80; source/absence search | Canonical owner/gap in §9/§38 |
| NFR-020 | Observability: Structured logs, metrics and alerts | A | Baseline 05:81; source/absence search | Canonical owner/gap in §9/§38 |
| NFR-021 | Auditability: Actor, operation, timestamp and change history | A | Baseline 05:82; source/absence search | Canonical owner/gap in §9/§38 |
| NFR-022 | Configuration: Versioned, validated business settings | P | Baseline 05:83; source/absence search | Canonical owner/gap in §9/§38 |
| NFR-023 | Compatibility: Supported browser and API compatibility | N | Baseline 05:84; source/absence search | Canonical owner/gap in §9/§38 |
| NFR-024 | SEO: Crawlable published content and metadata | P | Baseline 05:85; source/absence search | Canonical owner/gap in §9/§38 |
| NFR-025 | Integration resilience: Retry, rate limit and failure handling | P | Baseline 05:86; source/absence search | Canonical owner/gap in §9/§38 |
| NFR-026 | AI safety: Privacy, authorization and human review | A | Baseline 05:87; source/absence search | Canonical owner/gap in §9/§38 |
| NFR-027 | Research integrity: Reproducible analysis and ethical operations | A | Baseline 05:88; source/absence search | Canonical owner/gap in §9/§38 |
| NFR-028 | Deployment safety: Controlled migration and rollback | A | Baseline 05:89; source/absence search | Canonical owner/gap in §9/§38 |
| NFR-029 | Cost management: Infrastructure and API usage visibility | A | Baseline 05:90; source/absence search | Canonical owner/gap in §9/§38 |
| NFR-030 | Data lifecycle: Retention, archive, export and deletion | A | Baseline 05:91; source/absence search | Canonical owner/gap in §9/§38 |

Totals: **12 P, 16 A, 2 N**. NFR-015 accessibility and NFR-023 compatibility are N because their required tests were not executed.

## 12. Architecture Gap Analysis

Current layers collapse UI, direct SQL and business decisions into Next routes/actions. Target remains a modular monolith with explicit domain boundaries, central identity/storage/integration/event/audit services and additive migration—not a rewrite. Exact CAD mapping is in section 33. Primary risks: incompatible stateless IAM/local storage, missing domain ownership, no outbox/jobs, no migration ledger/rollback, and no operational evidence.

## 13. Frontend and UX Gap Analysis

Reusable strengths: bilingual shell, semantic headings/labels, skip link, ARIA accordion/alerts, responsive layouts, reduced-motion handling, admin lists and empty states. Limitations: no general page/service-detail/landing builder, no client/researcher portal, file selection silently truncates beyond five, redirect-based admin errors lose field context, no custom error/loading boundary, and no executed WCAG/browser/performance matrix. Evidence: `LandingView.tsx:24-44`, `InquiryForm.tsx:46-96,159-336`, `Faq.tsx:41-70`, `MotionProvider.tsx:13-46`, `actions.ts:20,55-56`.

## 14. Hardcoding and Admin-Control Register

HC dictionary is restored: HC-01 CMS/editorial; HC-02 branding/presentation; HC-03 business configuration; HC-04 workflow/approval; HC-05 communication/document templates; HC-06 integration configuration; HC-07 security invariants; HC-08 technical/financial invariants; HC-09 placeholder/sample; HC-10 developer/environment.

| ID | Exact location / current behavior | HC | Owner/mechanism; editor; validation/versioning | ACT |
| --- | --- | --- | --- | --- |
| HCF-01 | `src/lib/i18n.ts` hero/process/public copy | HC-01 | CMS drafts; editor; bilingual completeness + approval/version | ACT-07/03 |
| HCF-02 | `src/components/site/Header.tsx`, `Footer.tsx` navigation | HC-01 | CMS navigation; editor; valid route/access review/version | ACT-03 |
| HCF-03 | `settings.ts:16-74` default contact/company values | HC-09 | Business config; privileged editor; provenance/approval | ACT-05/07 |
| HCF-04 | `db/seed-data.mjs:84-118` sample testimonials | HC-09 | CMS; editor; consent/evidence/publish approval | ACT-08 |
| HCF-05 | public statistics/marketing claims in dictionary/defaults | HC-09 | CMS + verified metric source; editor/reviewer; evidence expiry | ACT-05 |
| HCF-06 | `options.ts:6+` budget bands | HC-03 | Pricing/business config; commercial admin; currency/range/version | ACT-07/10 |
| HCF-07 | `options.ts:22+` inquiry statuses | HC-04 | Lead workflow; operations owner; transition/role/version | ACT-07/04 |
| HCF-08 | `options.ts:49+` allowed extensions | HC-07 | Security policy; security admin only; safe allow-list/change approval | ACT-02 |
| HCF-09 | upload max/count policy in options/env | HC-07 | Security/storage policy; security/ops; bounded validation/change log | ACT-02 |
| HCF-10 | `session.ts:5` seven-day lifetime | HC-07 | IAM policy; security owner; bounded values/re-auth approval | ACT-05 |
| HCF-11 | all authenticated users treated as global admin | HC-07 | IAM/RBAC; security owner; deny-by-default/SoD/version | ACT-05/07 |
| HCF-12 | `uploads.ts` local path behavior | HC-10 | Storage adapter/environment; ops; containment/startup validation | ACT-05/07 |
| HCF-13 | `mail.ts` + inquiry route email subject/body/recipients | HC-05 | Notification templates; content + ops; escaping/locale/version/approval | ACT-07/03 |
| HCF-14 | `settings.ts:47-49` social URLs accept unsafe schemes | HC-06 | Integration/business config; privileged editor; HTTPS/domain allow-list | ACT-02 |
| HCF-15 | service icon names/presentation options | HC-02 | Catalog/theme configuration; editor; asset allow-list/version | ACT-03 |
| HCF-16 | service starting price integer shown publicly | HC-08 | Catalog/rate card; commercial/finance approval; currency/effective dates | ACT-07/10 |
| HCF-17 | dashboard inquiry-count formulas | HC-08 | KPI registry; analytics owner; canonical formula/version/approval | ACT-07 |
| HCF-18 | security headers in `next.config.mjs:6-20` | HC-07 | Code/edge policy; security/ops only; CSP tests/change review | ACT-02 |
| HCF-19 | `SITE_URL`, SMTP/DB/storage variables | HC-10 | validated environment/secret manager; ops; schema/startup checks | ACT-02 |
| HCF-20 | default locale/routing decisions | HC-03 | business/localization policy; content owner; supported-locale version | ACT-03 |

Count: **20 findings**. HC-07/08 are protected invariants and must not become unrestricted ordinary-admin settings.

## 15. Database Schema and Entity Gap Analysis

Read-only metadata previously verified PostgreSQL 17.10, seven tables/63 columns. Present entities: admins; services; testimonials; FAQs; settings; inquiries; inquiry files. Target logical entities are catalogued in baseline 04 and are mostly absent. Existing constraints: all PKs, unique admin email/inquiry ref, testimonial rating check, inquiry status check, service FK `SET NULL`, inquiry-file FK `CASCADE`; missing selected checks for language/contact/budget/nonnegative values/bilingual pairing, file stored-name uniqueness and stronger reference invariants.

## 16. Database Relationship and Migration Assessment

Current relationships: service `0..1 → many` inquiries; inquiry `1 → many` files. Target requires contact↔organization, lead→opportunity→quotation version→order, order→projects/invoices, project→tasks/researchers/datasets/deliverables, invoice↔payment allocations, journal→balanced lines, conversation→messages and files↔authorized records. Physical schema is Phase 05 work and is not finalized here.

Migration candidates (10): admins→central identity; inquiries→contact/lead/activity; status→lead workflow; files/local objects→file records/R2; services→versioned catalog; price strings→reviewed rate cards; testimonials→consented CMS; FAQs→versioned CMS/KB; settings→typed versioned config; synchronous email→notification events/templates. Every path is additive, idempotent, observable and reversible; no migration ran.

## 17. Identity, Authentication and RBAC

Single-admin email/password login, signed HTTP-only cookie and `requireAdmin` guards exist. Missing lifecycle, recovery/MFA, disablement, central revocation, session inventory, role/permission/record scope, re-auth and audit. Stateless tokens remain usable after password change (`session.ts:21-42`, `actions.ts:181-182`). Current global-admin model is `IMP-06`; replace target-incompatible session/authorization while migrating the admin record (`ACT-05` primary, `ACT-07` secondary).

## 18. Guest Identity and Communication

Public inquiry submission is not a guest conversation: no stable secure guest token, recovery, identity link, conversation/message/read receipt, assignment/presence or realtime channel. `inquiries` can seed contact/lead migration only. Status `IMP-00` for target communication and guest identity; GAP-0002/0015.

## 19. Facebook, Marketing and Integration

Only a configurable Facebook URL appears in footer settings. No provider adapter, credential vault, OAuth, signature verification, webhook receipt/replay/idempotency, Lead Ads, campaigns, Pixel/CAPI deduplication, consent gate or attribution record exists. External prerequisites include OD-13 Meta eligibility and approved privacy policy. GAP-0009–0011.

## 20. CRM and Sales

Inquiry rows/list/status are `IMP-01` placeholders, not CRM or sales: no canonical contacts/organizations/client relationships, duplicate resolution, consent, ownership, qualification, assignment, activity/follow-up, pipeline/opportunity or segmentation. Preserve provenance and migrate (`ACT-06` primary, `ACT-07` secondary); do not relabel inquiry status as compliance.

## 21. Services and Commercial Management

Service CRUD/cards and starting-price presentation are reusable partial catalog scaffolds. Missing packages/variants/add-ons/versioning, rate cards/effective dates, cost/margin/discount approvals, technical assessment, quotation versions/acceptance, agreement/order/amendment and immutable commercial snapshots. OD-01/02/09/10 block values/policies.

## 22. Research Project and Workflow Management

No project/readiness/milestone/task/template, method, dataset/version, analysis record, reproducibility or ethics workflow was found. R1 needs basic project tracking only; R2 adds managed research lifecycle. OD-03/04 must govern permitted research and sensitive datasets. Advanced IRB tracking from legacy SRS is an owner-review potential omission, not silently approved scope.

## 23. Workforce and Quality Management

No researcher profile/skill/capacity/assignment/time/compensation or quality template/review/finding/revision/deliverable approval exists. R1 requires minimum independent QA and authorized delivery; R2 adds advanced research workflow/workforce. Legacy employee HR, attendance, leave, payroll and performance remain outside current baseline pending owner decision.

## 24. Dedicated Portal Assessment

The admin UI is not a client/researcher portal. No scoped client orders/invoices/messages/deliverables or researcher assignments/tasks/settlement workspace exists. R1 can use controlled authorized delivery without claiming the full R2 portal capability; access must still use central IAM/RBAC/file authorization.

## 25. Finance, Accounting and Settlement

Corrected sequencing:

| Boundary | Minimum timing | Content | Decisions |
| --- | --- | --- | --- |
| Financial integrity foundation | R0 | balanced double-entry invariant, immutable posting/audit, periods/currency/precision, idempotent financial events | OD-11 |
| Minimum ledger | before R1 billing | chart/account subset, journal header/lines, debit=credit, source reference, reversal—not “ledger-lite” | OD-11 |
| Basic billing/payment records | R1 | invoice/payment status, terms, gateway refs, controlled receipt | OD-10/12 |
| Allocation/reconciliation/adjustment | R1 minimum then R3 depth | payment allocations, duplicate protection, reconciliation state, refund/credit/reversal history | OD-10–12 |
| Advanced accounting/reporting | R3 | expenses, AR/AP, tax, periods, statements, profitability | OD-11 |
| Workforce settlement | R3 | approved payable, settlement batch/payment | OD-08/11 |

GAP-0025 is P0/R0→R3; GAP-0026 P1/R1→R3; GAP-0027 P2/R3. Entire finance is not deferred to R4.

## 26. CMS, Visual Builder and SEO

Admin CRUD covers services/testimonials/FAQs/settings; public bilingual content, metadata, sitemap and robots exist. Missing generic pages/navigation/templates, visual builder, draft/review/version/schedule/rollback, redirects, schema management and editorial SEO. Current content is directly live; seeded/sample claims require provenance and approval.

## 27. Cloudflare R2 and Document Management

Files are buffered in memory, stored locally and downloaded through an admin guard. Missing central PostgreSQL file metadata ownership, R2 adapter, streaming/early limits, magic/MIME/malware scan, quarantine, version/retention/legal hold, access grants/logs, signed delivery and restore proof. Local objects require hash/copy/verify migration.

## 28. Automation, AI and Business Intelligence

No outbox/durable jobs, automation builder/approvals, AI provider/model/prompt/privacy/budget/review controls, permission-aware KB or canonical KPI registry exists. Basic inquiry counts are `IMP-01`. R0 provides durable events/jobs; R1 operational reporting; automation is R4, scalable intelligence R5.

## 29. Security and Privacy

Positive controls: parameterized SQL, Zod, HTTP-only cookie, route guards, transaction for inquiry DB writes, upload count/extension/size checks and some headers. Material issues: original SEC-01–07; no centralized RBAC/audit/consent/retention/deletion; file quarantine absent; missing CSP/HSTS/Permissions; DB TLS identity disabled; process-local spoofable rate limiting. No exploit or mutation test was performed.

## 30. Historical Issue Reconciliation

Original meanings are preserved. “Current evidence” is static unless stated. Recommended treatments use the restored dictionary.

| Original ID | Original description / severity / evidence | Current evidence & status | Current severity | Gap | Treatment | Limitation |
| --- | --- | --- | --- | --- | --- | --- |
| SEC-01 | Nodemailer/Zod audit advisories; HIGH; manifest/lock/audit output | Versions unchanged; advisory currency NOT REVERIFIED | High historical | 0035 | ACT-08 primary; ACT-02 secondary | no fresh authorized advisory query |
| SEC-02 | Body parsed/files buffered before effective limit; HIGH; `route.ts:26-29`, `uploads.ts:55` | Same source behavior; OPEN | High | 0008,0035 | ACT-04/02 | edge limits unverified |
| SEC-03 | Password change cannot revoke token; HIGH; `session.ts:21-42`, `actions.ts:181` | Same; OPEN | High | 0001,0035 | ACT-05/07 | authenticated test not run |
| SEC-04 | DB TLS verification disabled; MEDIUM; `db.ts:12`, scripts | `rejectUnauthorized:false`; OPEN | Medium | 0035 | ACT-04/02 | provider CA context unknown |
| SEC-05 | Spoofable/process-local limiter; MEDIUM; `rate-limit.ts:1-22` | Same; OPEN | Medium | 0035 | ACT-05/03 | proxy topology unknown |
| SEC-06 | Extension-only upload validation; MEDIUM; `uploads.ts`, `options.ts` | No signature/scan/quarantine; OPEN | Medium | 0008 | ACT-05/03 | no malicious upload test |
| SEC-07 | CSP/HSTS/Permissions absent; MEDIUM; config/runtime | Runtime absence previously observed; OPEN | Medium | 0035 | ACT-02 | HTTPS-edge policy unknown |
| BE-01 | Partial upload failure can orphan files; MEDIUM; upload/API flow | Control flow unchanged; OPEN | Medium | 0008 | ACT-04/07 | failure injection prohibited |
| DB-01 | Domain invariants app-only; MEDIUM; schema/options | Schema unchanged; OPEN | Medium | 0036 | ACT-03 | target constraints Phase 05 |
| DB-02 | Settings multi-save non-transactional; MEDIUM; `actions.ts:158-170` | Loop still non-transactional; OPEN | Medium | 0003,0036 | ACT-04 | failure injection prohibited |
| DEVOPS-01 | No automated tests/CI; MEDIUM; manifest/inventory | Still absent; OPEN | Medium | 0034,0039 | ACT-06 | no CI provider inspected externally |
| DEVOPS-02 | Local disk/process state blocks scaling; MEDIUM; uploads/limiter | Still present; OPEN | Medium | 0007,0035 | ACT-05/07 | deployment topology unknown |
| PERF-01 | Dynamic FS traces whole project; MEDIUM; historical build warnings | Source cause present; OPEN, runtime not rerun | Medium | 0034 | ACT-04 | build prohibited |
| BE-02 | Admin mutations do not verify affected rows; LOW; `actions.ts:24-155` | Same; OPEN | Low | 0036 | ACT-02 | mutation test prohibited |
| DB-03 | No ordered migration ledger; LOW; schema/scripts | Same; OPEN | Low | 0036 | ACT-06 | none |
| AUTH-02 | All admins global authority; LOW; auth/actions | Same; OPEN; target raises business priority | Low security | 0001 | ACT-05/07 | role values OD-07 |
| CFG-01 | Social URL scheme unvalidated; LOW; settings/footer | Same; OPEN | Low | 0035,0037 | ACT-02 | admin mutation not tested |
| QA-01 | No lint command/config; LOW; package | Same; OPEN | Low | 0034 | ACT-06 | no execution |
| DEP-01 | Two extraneous installed packages; LOW; historical `npm ls` | NOT REVERIFIED; install tree mutable/excluded | Low historical | 0034 | ACT-08 | no fresh dependency command |
| DOC-01 | README test claims conflict; LOW; README lines 291-310 | Same text; OPEN | Low | 0039 | ACT-04 | historical environments unknown |
| BIZ-01 | Sample reviews/stats/contact defaults live; INFO; seed/runtime | Source remains; runtime historically verified | Informational | 0004,0037 | ACT-05/07 | business truth unknown |
| DEVOPS-03 | No health/monitoring/backup proof; INFO; inventory/README | Still absent; OPEN | Informational | 0034 | ACT-06 | provider controls unknown |
| AUTH-01 | No MFA/reset/disable/session inventory/audit; INFO | Still absent; OPEN; now target-mandatory | Informational historical | 0001 | ACT-06/10 | role/policy ODs |
| ARCH-01 | Direct SQL/business logic in UI boundaries; INFO; SQL inventory | Same; OPEN | Informational | 0036 | ACT-04 | incremental boundary design later |
| CFG-02 | Status/budget/policy/copy code-bound; INFO; options/i18n | Same; OPEN | Informational | 0003,0037 | ACT-07/10 | ownership decisions needed |

Counts: **25 actual original IDs; 3 High, 10 Medium, 7 Low, 5 Informational; 23 OPEN, 2 NOT REVERIFIED (SEC-01, DEP-01)**. V2’s substituted `DATA/OPS/WEB` IDs are retired as reporting errors, not historical findings. Original audit also contains a naming-order conflict: `AUTH-02` appears before `AUTH-01`; identifiers are preserved without renumbering.

## 31. API and Integration Inventory

Routes/pages: `/`, `/en`, `/admin/login`, `/admin`, `/admin/inquiries`, `/admin/inquiries/[id]`, `/admin/services`, `/admin/services/[id]`, `/admin/testimonials`, `/admin/testimonials/[id]`, `/admin/faqs`, `/admin/faqs/[id]`, `/admin/settings`, `/sitemap.xml`, `/robots.txt`. Explicit APIs: `POST /api/inquiries` (public, rate/honeypot/Zod/file checks; not mutation-tested) and `GET /api/admin/files/[id]` (admin guard; unauthenticated 401 observed). Twelve server actions: login, logout, update/delete inquiry, save/delete service, testimonial and FAQ, save settings, change password. No external integration endpoint exists.

## 32. Business Workflow and State-Machine Coverage

| ID | Actual workflow | Disposition | Gap / evidence |
| --- | --- | --- | --- |
| BW-01 | Facebook Lead → CRM | IMP-00 | 0009–0014; Meta/CRM search absent |
| BW-02 | Visitor → Guest Conversation | IMP-00 | 0002,0015 |
| BW-03 | Guest → Verified User | IMP-00 | 0001–0002 |
| BW-04 | Lead → Qualified Opportunity | IMP-00 | 0013–0014 |
| BW-05 | Opportunity → Technical Assessment | IMP-00 | 0014,0018 |
| BW-06 | Assessment → Approved Quotation | IMP-00 | 0018 |
| BW-07 | Quotation → Agreement & Order | IMP-00 | 0019 |
| BW-08 | Order → Invoice & Payment Schedule | IMP-00 | 0025–0026 |
| BW-09 | Financial Readiness → Project Activation | IMP-00 | 0020,0025–0026 |
| BW-10 | Project → Researcher Assignment | IMP-00 | 0020,0022 |
| BW-11 | Research Task → Output | IMP-00 | 0021–0023 |
| BW-12 | Output → Quality Review | IMP-00 | 0023 |
| BW-13 | Review Failure → Revision | IMP-00 | 0023 |
| BW-14 | Approved Deliverable → Client Release | IMP-00 | 0023–0024 |
| BW-15 | Client Feedback → Revision Assessment | IMP-00 | 0023–0024 |
| BW-16 | Scope Change → Commercial Amendment | IMP-00 | 0019 |
| BW-17 | Work → Compensation Approval | IMP-00 | 0022,0027 |
| BW-18 | Payable → Settlement | IMP-00 | 0025,0027 |
| BW-19 | Refund → Financial Adjustment | IMP-00 | 0025–0026 |
| BW-20 | Project Closure → Archive/Retention | IMP-00 | 0020,0033 |
| BW-21 | CMS Draft → Review → Publish | IMP-02 | direct CRUD only; 0005 |
| BW-22 | Upload → Scan → Authorized Access | IMP-02 | validate/store/guard but no scan/R2; 0007–0008 |
| BW-23 | Event → Automation | IMP-00 | 0029–0030 |
| BW-24 | AI Request → Policy → Review | IMP-00 | 0031 |
| BW-25 | Records → KPI/Financial Reports | IMP-00 | 0025,0032 |

Totals: **2 partial, 23 absent**.

## 33. Cross-Module Ownership and Duplication

CR dispositions: `CR-01 NI; CR-02 NI; CR-03 NI; CR-04 NI; CR-05 NI; CR-06 NI; CR-07 NI; CR-08 NI; CR-09 NI; CR-10 NI; CR-11 NI; CR-12 NC; CR-13 NI; CR-14 NI; CR-15 NI; CR-16 NI; CR-17 NI; CR-18 NI; CR-19 NI; CR-20 P; CR-21 NI; CR-22 NI; CR-23 NI; CR-24 PLAN`. `NI` = not implemented, `NC` = current local file design non-conforming. Totals: **1 P, 1 PLAN, 22 NI/NC**.

CAD dispositions: `CAD-01 P; CAD-02 P; CAD-03 P; CAD-04 A; CAD-05 A; CAD-06 A; CAD-07 A; CAD-08 A; CAD-09 A; CAD-10 A; CAD-11 A; CAD-12 A; CAD-13 A; CAD-14 A; CAD-15 A; CAD-16 A; CAD-17 A; CAD-18 A; CAD-19 A; CAD-20 A; CAD-21 A; CAD-22 A; CAD-23 A; CAD-24 A; CAD-25 P; CAD-26 A; CAD-27 A; CAD-28 P`. Totals: **5 P, 23 A**. Exact statements are baseline 05:153–180; no CAD is treated as an implemented decision merely because proposed.

Canonical ownership remains baseline 04: identity owns actors; CRM contact/client relationships; CMS presentation not facts; quotation accepted snapshot; order commitment; project delivery; finance postings; storage file records/access; audit immutable evidence; KPI registry definitions.

Individual CR/CAD source mapping:

| ID | Actual statement | Disposition | Exact reference |
| --- | --- | --- | --- |
| CR-01 | Guest vs registered user | NI | Baseline 05:125 |
| CR-02 | IP-based customer identification | NI | Baseline 05:126 |
| CR-03 | Contact vs client account | NI | Baseline 05:127 |
| CR-04 | Lead vs opportunity | NI | Baseline 05:128 |
| CR-05 | Service price vs accepted quote | NI | Baseline 05:129 |
| CR-06 | Website content vs business records | NI | Baseline 05:130 |
| CR-07 | Quotation vs order | NI | Baseline 05:131 |
| CR-08 | Order vs research project | NI | Baseline 05:132 |
| CR-09 | Project completion vs payment | NI | Baseline 05:133 |
| CR-10 | Revenue vs cash collected | NI | Baseline 05:134 |
| CR-11 | Researcher fee vs paid settlement | NI | Baseline 05:135 |
| CR-12 | Module-specific file systems | NC | Baseline 05:136 |
| CR-13 | Duplicate form builders | NI | Baseline 05:137 |
| CR-14 | Module-specific notifications | NI | Baseline 05:138 |
| CR-15 | Multiple approval engines | NI | Baseline 05:139 |
| CR-16 | Multiple background job systems | NI | Baseline 05:140 |
| CR-17 | Module-specific AI integration | NI | Baseline 05:141 |
| CR-18 | Different KPI formulas | NI | Baseline 05:142 |
| CR-19 | Marketing tracking vs privacy | NI | Baseline 05:143 |
| CR-20 | Admin flexibility vs system security | P | Baseline 05:144 |
| CR-21 | Automation vs domain validation | NI | Baseline 05:145 |
| CR-22 | Archive vs permanent deletion | NI | Baseline 05:146 |
| CR-23 | Internal research vs external marketplace | NI | Baseline 05:147 |
| CR-24 | Immediate launch vs full OS completion | PLAN | Baseline 05:148 |
| CAD-01 | Preserve suitable existing Next.js code | P | Baseline 05:153 |
| CAD-02 | Modular monolith architecture | P | Baseline 05:154 |
| CAD-03 | Central identity and revocable sessions | P | Baseline 05:155 |
| CAD-04 | Secure guest identity token | A | Baseline 05:156 |
| CAD-05 | Granular RBAC and record-level access | A | Baseline 05:157 |
| CAD-06 | Central R2 storage engine | A | Baseline 05:158 |
| CAD-07 | Provider-independent integration adapters | A | Baseline 05:159 |
| CAD-08 | Durable webhook processing | A | Baseline 05:160 |
| CAD-09 | Transactional event outbox | A | Baseline 05:161 |
| CAD-10 | PostgreSQL-based initial background jobs | A | Baseline 05:162 |
| CAD-11 | Versioned dynamic forms | A | Baseline 05:163 |
| CAD-12 | Central customer identity | A | Baseline 05:164 |
| CAD-13 | Configurable sales pipelines | A | Baseline 05:165 |
| CAD-14 | Versioned pricing engine | A | Baseline 05:166 |
| CAD-15 | Immutable accepted commercial snapshots | A | Baseline 05:167 |
| CAD-16 | Independent project and financial lifecycles | A | Baseline 05:168 |
| CAD-17 | Reproducible research data management | A | Baseline 05:169 |
| CAD-18 | Independent quality approval | A | Baseline 05:170 |
| CAD-19 | Double-entry accounting | A | Baseline 05:171 |
| CAD-20 | Central notification and SLA engine | A | Baseline 05:172 |
| CAD-21 | Visual workflow automation | A | Baseline 05:173 |
| CAD-22 | Provider-independent AI Gateway | A | Baseline 05:174 |
| CAD-23 | Permission-aware knowledge retrieval | A | Baseline 05:175 |
| CAD-24 | Canonical KPI and analytics registry | A | Baseline 05:176 |
| CAD-25 | Versioned CMS publishing | P | Baseline 05:177 |
| CAD-26 | Automated testing and CI/CD | A | Baseline 05:178 |
| CAD-27 | Additive migration and controlled rollback | A | Baseline 05:179 |
| CAD-28 | Central security and audit infrastructure | P | Baseline 05:180 |

## 34. Testing and Verification Assessment

No application test suite or CI manifest was found; scripts expose dev/build/start/typecheck/migrate/seed/admin/setup only. This correction executed no build, test, lint, typecheck, mutation, accessibility, browser, load, restore, failure-injection or provider test. Static confirmed absence/non-conformance is distinguished from a runtime test failure. Future plans: unit domain invariants; integration DB/outbox/file policies; contract/webhook/idempotency; E2E R1 journeys; security authorization/upload/session; WCAG/browser/performance; backup/restore and controlled-failure drills.

## 35. Production Infrastructure and Operational Readiness

No production deployment manifest, structured telemetry/alert contract, health/SLO evidence, automated backup/restore drill, RPO/RTO proof, incident runbook, CI/CD rollback or cost visibility was found. Local persistent disk and process limiter are not horizontally safe. External/provider controls may exist but were not evidenced; readiness remains NOT VERIFIED/NOT READY, not a claim about an unseen provider.

## 36. Existing Code Reusability Register

| Asset | Evidence | Treatment / condition |
| --- | --- | --- |
| Next App Router shell | routes/layouts | ACT-02; preserve while adding boundaries |
| bilingual route/layout | `/`, `/en`, i18n | ACT-03; governed content/translation QA |
| responsive public components | `src/components/site/**` | ACT-02; accessibility evidence |
| admin shell/forms | `src/components/admin/**` | ACT-03; remove global-role assumption |
| login UI/validation | login page/Zod | ACT-05 target auth, preserve UX patterns |
| parameterized DB helper | `src/lib/db.ts` | ACT-02/04 TLS/repos/telemetry |
| Zod validation | `validation.ts` | ACT-02; domain schemas |
| inquiry transaction | API route | ACT-07 into CRM/lead |
| guarded file GET | file route | ACT-03 after central policy/R2 |
| content CRUD patterns | admin actions/pages | ACT-03 with version/publish/audit |
| sitemap/robots | sitemap/static | ACT-03 with CMS/redirect/schema |
| security header baseline | next config | ACT-02 with tested policies |

Count: **12**. Reuse is not compliance.

## 37. Data Preservation and Migration Risk Register

Ten candidates are listed in section 16. Principal risks: identity lockout; duplicate/mislinked contacts; semantic status mismatch; file loss/hash drift; unapproved price conversion; missing testimonial consent; configuration type/secret confusion; notification duplication; financial opening-balance imbalance; audit/provenance loss. Controls required: immutable source IDs, dry-run/reconciliation, additive schema, idempotency keys, checksums, exception queues, dual-read/cutover criteria, rollback, record counts and owner sign-off. No data values beyond prior aggregate counts were read and no migration was executed.

## 38. Master Gap Register

Every row includes ownership, requirements, observation/evidence, IMP/security, priority, minimum/full release, treatment, dependency/migration, AC, confidence/limitation. Source line numbers refer to current repository files; absence rows use the section 5 search scope.

| Gap / title | Owner; secondary | Requirements / exact baseline ref | Observation; source evidence | IMP; security | Priority; min→full release | Primary / secondary ACT; dependencies/migration | AC; confidence / limitation |
| --- | --- | --- | --- | --- | --- | --- | --- |
| GAP-0001 IAM/RBAC/revocation | RB-01; all | FR-001/002; NFR-001/002; 05:8-9,62-63 | stateless admin cookie; `session.ts:5,21-42`, `auth.ts`, `actions.ts:181` | IMP-06; High | P0; R0→R1 | ACT-05/07; DB, OD-07; migrate admin | AC01/02; High; no auth mutation |
| GAP-0002 guest identity | RB-01; 11/13 | FR-003; CR-01/02; 05:10,125-126 | none; identity/guest/conversation search | IMP-00 | P1; R1→R1 | ACT-06/10; IAM/privacy | AC11-13; High; runtime journey absent |
| GAP-0003 business config | RB-02; all | FR-004,NFR-022; 05:11,83 | untyped `settings`; `settings.ts`, `actions.ts:158-170` | IMP-02; Low | P1; R1→R3 | ACT-03/07; ownership; migrate keys | AC32; High |
| GAP-0004 verified public content | RB-03; 02/14/29 | FR-005/006; 05:12-13 | mixed DB/code/sample claims; `i18n.ts`, `settings.ts`, seed | IMP-02; Low | P1; R1→R1 | ACT-03/07; content approval | AC31/32; High; truth owner unknown |
| GAP-0005 CMS publishing/builder | RB-04; 03/05 | FR-006/007,CAD-25; 05:13-14,177 | bounded direct CRUD, no drafts/versions | IMP-02 | P1; R1 minimum→R4 advanced | ACT-03/04; IAM/storage | AC32/33; High |
| GAP-0006 SEO governance | RB-05; 03/04 | FR-008,NFR-024; 05:15,85 | metadata/sitemap only; `layout.tsx`, `sitemap.ts` | IMP-02 | P1; R1→R3 | ACT-03/02; CMS | AC34; High; crawler test absent |
| GAP-0007 R2/file records | RB-06; all | FR-009,CAD-06; 05:16,158 | local path/files; `uploads.ts:8,47-69`, schema 80+ | IMP-06; High | P0; R0→R1 | ACT-05/07; OD-16; checksum migration | AC03/04; High |
| GAP-0008 file security/lifecycle | RB-06/30; all | FR-010,NFR-005,BW-22; 05:17,66,117 | buffer/extension only; uploads/options/file route | IMP-02; High | P0; R0→R2 | ACT-05/03; R2/IAM/scanner; migrate | AC03; High; malware test prohibited |
| GAP-0009 integration framework | RB-07; 08/09 | FR-011,CAD-07-10; 05:18,159-162 | no adapters/webhook/outbox/jobs; search scope | IMP-00; Medium | P1; R0 foundation→R3 | ACT-06/10; credentials/jobs | AC06/07/36; High |
| GAP-0010 Meta/Lead Ads/Pixel | RB-08;07/09/11 | FR-012-014; 05:19-21 | footer URL only; no Meta symbols/routes | IMP-00; Medium | P1; R1→R3 | ACT-06/10; OD-13, consent | AC06/07; High; external eligibility |
| GAP-0011 attribution | RB-09;08/11/29 | FR-015,CR-19; 05:22,143 | no touchpoint/conversion model | IMP-00 | P1; R1→R3 | ACT-06; integration/consent | AC08; High |
| GAP-0012 forms/landing | RB-10;04/11 | FR-016,CAD-11; 05:23,163 | fixed `InquiryForm.tsx`, no definitions/versions | IMP-01 | P1; R1→R3 | ACT-06/07; CMS/CRM | AC07/09; High |
| GAP-0013 CRM/customer 360 | RB-11;12/13 | FR-017/018,CAD-12; 05:24-25,164 | inquiry fields only; schema 59-78/admin pages | IMP-01 | P1; R1→R3 | ACT-06/07; IAM; migrate inquiries | AC09; High |
| GAP-0014 lead/sales | RB-12;11/29 | FR-019-021,CAD-13; 05:26-28,165 | inquiry status only; `options.ts:22`, pages | IMP-01 | P1; R1→R3 | ACT-06/07; CRM/forms | AC10; High |
| GAP-0015 communication inbox | RB-13;01/11/26 | FR-022/023; 05:29-30 | no conversations/messages/realtime | IMP-00; Medium | P1; R1→R2 | ACT-06; guest/CRM/notifications | AC11-15; High |
| GAP-0016 service catalog | RB-14;03/15 | FR-024; 05:31 | service table/cards lack versions/packages | IMP-02 | P1; R1 basic→R3 | ACT-03/07; OD-01 | AC16; High |
| GAP-0017 pricing | RB-15;14/16 | FR-025/026,CAD-14; 05:32-33,166 | integer starting price/budget bands only | IMP-01 | P1; R1 basic→R3 | ACT-06/10; OD-02/09 | AC16/17; High |
| GAP-0018 quotation/assessment | RB-16;11/15 | FR-027/028,CAD-15; 05:34-35,167 | no entities/routes/symbols | IMP-00 | P1; R1 basic→R3 | ACT-06/10; CRM/pricing | AC16-18; High |
| GAP-0019 agreement/order | RB-17;16/18/24 | FR-029,CR-07; 05:36,131 | absent | IMP-00 | P1; R1 minimum→R3 | ACT-06/10; accepted quote, OD-10 | AC19/20; High |
| GAP-0020 projects | RB-18;17/19 | FR-030/031; 05:37-38 | absent | IMP-00 | P1; R1 basic→R2 | ACT-06; order/readiness | AC21; High |
| GAP-0021 research/reproducibility | RB-19;06/18/21 | FR-033/034,NFR-027; 05:40-41,88 | absent | IMP-00 | P2; R2→R2 | ACT-06/10; OD-03/04 | AC23/24; High |
| GAP-0022 workforce/resources | RB-20;01/18/25 | FR-032/037; 05:39,44 | absent | IMP-00 | P2; R2→R3 | ACT-06/10; OD-07/08 | AC22/30; High |
| GAP-0023 quality/delivery | RB-21;18/19/22 | FR-034/035; 05:41-42 | absent | IMP-00; Medium | P1; R1 min QA/delivery→R2 | ACT-06; storage/RBAC | AC24/25; High |
| GAP-0024 portals | RB-22;01/11/18 | FR-036/037; 05:43-44 | admin UI only; route inventory | IMP-00 | P2; R2→R3 | ACT-06; IAM/domain APIs | AC22/25; High |
| GAP-0025 balanced finance foundation | RB-23;24/29/30 | FR-038/040/042,NFR-007,CAD-19; 05:45,47,49,68,171 | no ledger/accounts/postings; schema search | IMP-00; High integrity | P0; R0→R3 | ACT-06/10; OD-11; opening/provenance | AC28/29/40; High |
| GAP-0026 billing/payment | RB-24;17/23 | FR-039/040; 05:46-47 | absent | IMP-00; High integrity | P1; R1→R3 | ACT-06/10; ledger, OD-10/12 | AC26/27/29; High |
| GAP-0027 settlement | RB-25;20/23 | FR-041; 05:48 | absent | IMP-00; Medium | P2; R3→R3 | ACT-06/10; OD-08/11 | AC30; High |
| GAP-0028 notification/SLA | RB-26;13/all | FR-043,CAD-20; 05:50,172 | synchronous mail only; route 136-137/mail | IMP-01; Medium | P1; R1→R3 | ACT-06/07; jobs, OD-06/18 | AC15; High |
| GAP-0029 events/jobs | RB-30 infrastructure; all | FR-044,NFR-008/009,CAD-09/10; 05:51,69-70,161-162 | none; manifest/source search | IMP-00; High reliability | P0; R0→R3 | ACT-06; DB/outbox | AC36; High |
| GAP-0030 automation | RB-27; all | FR-045,CAD-21; 05:52,173 | absent | IMP-00 | P3; R4→R4 | ACT-09/10; events/domain registry | AC37; High |
| GAP-0031 AI/KB | RB-28;07/30 | FR-046/047,NFR-026,CAD-22/23; 05:53-54,87,174-175 | absent | IMP-00; Medium | P3; R4 min→R5 | ACT-09/10; policy/providers | AC38/39; High |
| GAP-0032 KPI/reporting | RB-29; all | FR-048,CAD-24; 05:55,176 | inquiry counts only; admin dashboard | IMP-01 | P1; R1 basic→R5 | ACT-06/07; verified records | AC40; High |
| GAP-0033 privacy/audit/lifecycle | RB-30; all | FR-049,NFR-003/021/030,CAD-28; 05:56,64,82,91,180 | no consent/audit/retention | IMP-00; High | P0; R0→R3 | ACT-06/10; policies OD-05 | AC02/05; High |
| GAP-0034 QA/ops/DR | RB-30; all | FR-050,NFR-012-14/019/020/028; 05:57,73-75,80-81,89 | no tests/CI/telemetry/restore proof | IMP-00; High | P0; R0→R5 | ACT-06/10; OD-14/15/17 | AC04/05/35; High; tests prohibited |
| GAP-0035 technical security debt | RB-30;01/06/07 | NFR-001/002/004/005/025; 05:62-66,86 | SEC-01–07 current evidence | IMP-02; High | P0; R0→R1 | ACT-04/08; provider context | AC01-05; High; advisory not refreshed |
| GAP-0036 DB/migration integrity | RB-30; all | NFR-006/018/028,CAD-27; 05:67,79,89,179 | limited constraints/no ledger/rollback | IMP-02; Medium | P0; R0→R3 | ACT-03/04; additive migration | AC05/19; High |
| GAP-0037 hardcoded/unverified config | RB-02/04; all | FR-004/006,NFR-022; 05:11,13,83 | HC register; options/i18n/defaults | IMP-02; Low | P1; R1→R3 | ACT-07/10; owners/approval | AC31/32/34; High |
| GAP-0038 inquiry transitional model | RB-11/12;10 | FR-017-021; 05:24-28 | inquiry is not CRM/lead | IMP-01 | P1; R1→R1 | ACT-07/06; dedupe/provenance | AC09/10; High |
| GAP-0039 acceptance evidence | RB-30 QA; all | NFR-019,CAD-26; 05:80,178 | no suites/CI; docs conflict | IMP-00 | P1; R0 prerequisite→R5 | ACT-06/04; test data/env | AC01-40; High |
| GAP-0040 accessibility/performance/compat evidence | RB-03/30 | NFR-010/015/016/023; 05:71,76-77,84 | responsive intent; no executed matrix | IMP-07 for verification | P1; R1→R5 | ACT-06/02; test environment | AC35; Medium; no tests run |

Lineage: GAP-0001–0040 meanings retained. GAP-0025/26/27 release semantics corrected; GAP-0029 explicitly names events/jobs already implied in v2; no gap was split, merged, duplicated or renumbered.

## 39. Priority and Dependency Analysis

Distribution: **P0 9, P1 25, P2 4, P3 2, P4 0**. R0 gates: IAM, storage/file protection, balanced financial/audit foundation, durable events/jobs, privacy/audit, QA/ops, security debt and migration discipline. R1 consumes those foundations and adds website/content/CMS/SEO, Meta/attribution/forms, CRM/sales/chat, basic catalog/pricing/quote/agreement/project/QA-delivery/billing/notification/reporting. R2 completes managed research/workforce/quality/portals. R3 completes commercial/finance/settlement. R4 adds automation and governed AI; R5 scalable intelligence/expansion.

## 40. Facebook-First Release 1 Readiness

All listed capabilities are launch-mandatory. `B` = blocker.

| Capability / baseline reference | Current/evidence | Minimum R1 capability; dependencies | Gap / AC | B | External prerequisite / OD |
| --- | --- | --- | --- | --- | --- |
| Bilingual website; 08 R1 list, FR-005 | Partial; `/`,`/en` 200 | correct approved bilingual content | 0004/AC31 | Yes | OD-20 |
| Verified company content; 08 | sample/default/code copy | provenance + approval | 0004,0037/AC32 | Yes | OD-20 |
| Dynamic service pages; 08 | service section only | catalog-backed detail routes | 0016/AC32 | Yes | OD-01 |
| Campaign landing pages; 08 | absent | versioned landing/form | 0012/AC07 | Yes | campaign decisions |
| Facebook Lead Ads; 08 | absent | authorized ingest/idempotency | 0009-10/AC06-07 | Yes | OD-13 |
| Attribution; 08 | absent | source/touchpoint through lead | 0011/AC08 | Yes | consent policy |
| Consent-aware Pixel/CAPI; FR-014/CR-19 | absent | consent gate + dedup event | 0010-11,0033/AC08 | Yes | OD-13/05 |
| Accountless live chat; 08 | inquiry form only | realtime guest conversation | 0015/AC11 | Yes | channel policy |
| Secure guest identity; 08 | absent | recoverable token/link | 0002/AC12-13 | Yes | privacy policy |
| Central inbox; 08 | inquiry list only | conversations/messages/assignment | 0015/AC14 | Yes | OD-06/07 |
| Realtime incoming notification; 08 | synchronous email | persisted realtime alert | 0028-29/AC15 | Yes | OD-18 |
| CRM; 08 | inquiry placeholder | contact/org/client history | 0013,0038/AC09 | Yes | data governance |
| Lead assignment; 08 | absent | owner/queue/qualification | 0014/AC10 | Yes | OD-07 |
| Follow-up management; 08 | absent | activity/due/escalation | 0014,0028/AC10 | Yes | OD-06 |
| Basic quotation; 08 | absent | assessed/versioned accepted quote | 0017-18/AC16-18 | Yes | OD-01/02/09 |
| Basic billing/payment; 08 | absent | invoice/payment/allocation on balanced foundation | 0025-26/AC26-29 | Yes | OD-10-12 |
| Basic project tracking; 08 | absent | readiness/project/milestone/status | 0020/AC21 | Yes | service workflow |
| Controlled delivery; 08 journey | absent | independent QA + authorized file release | 0023/AC24-25 | Yes | QA policy |
| Secure R2 storage; 08 | local disk | R2 records/access/scan | 0007-08/AC03-04 | Yes | OD-16 |
| PostgreSQL business records; 08 | only website/inquiry schema | target R1 records/invariants | 0013,0036/AC09 | Yes | OD-15 |
| Role-based access; 08 | global admin | roles/record policy/revocation | 0001/AC01-02 | Yes | OD-07 |
| Auditability; 08 | absent | immutable actor/change/security audit | 0033/AC05 | Yes | retention OD-05 |
| Operational reporting; 08 | inquiry counts | verified lead/sales/project/billing dashboard | 0032/AC40 | Yes | metric owners |

Result: **0/23 fully ready; 23/23 launch blockers**. Additional foundation prerequisites, not double-counted as R1 capabilities: tests/CI, observability, backup/restore, migration rollback, privacy lifecycle, durable jobs, security remediation and minimum balanced ledger. Minimum independent QA/delivery is distinct from advanced R2 research workflow.

## 41. Master Acceptance Criteria Coverage

Result vocabulary: **PARTIAL**, **NOT SATISFIED** (confirmed absence/static non-conformance), **NOT VERIFIED** (required test not run or external prerequisite unavailable). No unexecuted test is called a runtime failure.

| AC / actual statement | Related requirements / gaps | Current evidence; method/class | Result / confidence | Required future verification |
| --- | --- | --- | --- | --- |
| AC-01 Central identity and revocable sessions work | FR001; 0001 | stateless cookie; static source | PARTIAL / High | lifecycle + revocation E2E/security |
| AC-02 Role and record-level access cannot be bypassed | FR002; 0001 | global admin guards only; static | PARTIAL / High | authorization matrix/adversarial tests |
| AC-03 Private files cannot be accessed without authorization | FR009-10; 0007-08 | unauth 401, admin-only path; runtime+static | PARTIAL / High | role/record/object access tests |
| AC-04 Database and R2 recovery tests pass | NFR013-14; 0007,0034 | R2 absent; no restore test | NOT VERIFIED / High | provision then DB+R2 restore drill |
| AC-05 Critical/high security findings resolved or mitigated | NFR001-05; 0035 | open SEC-01–03; static/historical | NOT SATISFIED / High | fixes + security review/advisories |
| AC-06 Authorized Facebook connection works | FR012; 0010 | integration absent; confirmed search | NOT SATISFIED / High | sandbox OAuth/capability test |
| AC-07 Meta test leads enter CRM without duplication | FR013; 0010/13 | Meta/CRM absent | NOT SATISFIED / High | signed webhook/idempotency E2E |
| AC-08 Campaign attribution is preserved | FR014-15; 0011 | model absent | NOT SATISFIED / High | consent-aware journey reconciliation |
| AC-09 Contact/organization relationships work | FR017-18; 0013 | entities absent | NOT SATISFIED / High | CRUD/dedupe/authorization tests |
| AC-10 Lead assignment/follow-up work | FR019-21; 0014 | domains absent | NOT SATISFIED / High | workflow/SLA E2E |
| AC-11 Guest can message without registration | FR022; 0015 | fixed inquiry, no conversation | NOT SATISFIED / High | realtime guest chat E2E |
| AC-12 Guest securely recovers same conversation | FR003/022; 0002 | guest token absent | NOT SATISFIED / High | token recovery/security tests |
| AC-13 Guest history links to verified account | FR003; 0002 | link absent | NOT SATISFIED / High | conversion/merge/audit test |
| AC-14 Incoming messages appear in central inbox | FR022-23; 0015 | inbox absent | NOT SATISFIED / High | channel→inbox E2E |
| AC-15 Notifications/SLA escalation work | FR043; 0028-29 | synchronous emails only | NOT SATISFIED / High | clock/retry/escalation failure tests |
| AC-16 Service pricing/quotation calculations correct | FR024-28; 0016-18 | no governed engine/quote | NOT SATISFIED / High | golden calculation/version tests |
| AC-17 Discount/margin approval rules work | FR026; 0017 | absent | NOT SATISFIED / High | boundary/approval/SoD tests |
| AC-18 Accepted quotation versions immutable | FR028; 0018 | absent | NOT SATISFIED / High | concurrency/immutability test |
| AC-19 Order creation idempotent | FR029; 0019 | absent | NOT SATISFIED / High | replay/concurrency test |
| AC-20 Commercial changes preserve agreements | FR029; 0019 | absent | NOT SATISFIED / High | amendment/history test |
| AC-21 Projects activate only after readiness | FR030; 0020 | absent | NOT SATISFIED / High | readiness state-machine test |
| AC-22 Researcher access limited to assignments | FR032/037; 0022/24 | absent | NOT SATISFIED / High | record-scope adversarial test |
| AC-23 Dataset/analysis versions traceable | FR033; 0021 | absent | NOT SATISFIED / High | lineage/reproduction test |
| AC-24 Quality review/revision workflows work | FR034; 0023 | absent | NOT SATISFIED / High | independent reviewer E2E |
| AC-25 Final delivery requires authorized approval | FR035; 0023 | absent | NOT SATISFIED / High | bypass/approval/release test |
| AC-26 Invoices/payment allocations reconcile | FR039; 0025-26 | absent | NOT SATISFIED / High | ledger/subledger reconciliation |
| AC-27 Duplicate payments do not duplicate collections | FR039; 0026 | absent | NOT SATISFIED / High | webhook replay/concurrency |
| AC-28 Posted entries remain balanced | FR038; 0025 | ledger absent | NOT SATISFIED / High | property/concurrency/reversal tests |
| AC-29 Refund/adjustment preserves history | FR040; 0025-26 | absent | NOT SATISFIED / High | reversal/audit/reconciliation |
| AC-30 Settlement matches approved compensation | FR041; 0027 | absent | NOT SATISFIED / High | payable-to-payment reconciliation |
| AC-31 Bangla and English content render correctly | FR005/NFR017; 0004 | two routes returned 200; correctness/completeness not checked | PARTIAL / Medium | linguistic, visual, fallback E2E |
| AC-32 Admin manages approved website content | FR006; 0005 | limited service/testimonial/FAQ/settings CRUD | PARTIAL / High | full CMS permission/publish E2E |
| AC-33 Draft content not publicly exposed | FR006-07; 0005 | no draft state; static absence | NOT SATISFIED / High | draft/review/publish authorization |
| AC-34 SEO metadata, sitemap and redirects work | FR008; 0006 | metadata/sitemap work; redirects absent | PARTIAL / High | crawler/redirect/schema tests |
| AC-35 Responsive and accessibility checks pass | NFR015-16; 0040 | responsive intent only; no checks run | NOT VERIFIED / High | WCAG 2.2 AA/browser/device audit |
| AC-36 Durable events survive failures | FR044; 0029 | event/job system absent | NOT SATISFIED / High | crash/retry/outbox recovery test |
| AC-37 Automation respects permissions/approvals | FR045; 0030 | automation absent | NOT SATISFIED / High | authorization/human-gate test |
| AC-38 AI privacy/budget limits enforced | FR046; 0031 | AI absent | NOT SATISFIED / High | policy/budget/adversarial test |
| AC-39 AI failure does not stop core operations | FR046-47; 0031 | AI absent; isolation proof cannot run | NOT VERIFIED / High | provider outage/fallback test after implementation |
| AC-40 Reports match verified business records | FR048; 0032 | no canonical registry/target records | NOT SATISFIED / High | source-to-report reconciliation |

Totals: **0 verified pass, 6 partial (01,02,03,31,32,34), 31 not satisfied, 3 not verified (04,35,39)**.

## 42. Outstanding Decisions and Source Conflicts

| Decision timing | IDs | Rationale |
| --- | --- | --- |
| Before architecture can be finalized | OD-03,04,05,07,11,15,16,17 | ethics/data lifecycle/roles/accounting/platform/storage/recovery boundaries |
| Before foundation implementation | OD-14,15,16,17,18 | hosting, DB, R2, recovery, email providers |
| Before R1 launch | OD-01,02,05,06,07,09,10,11,12,13,17,18,20 | catalog/pricing/SLA/roles/commercial/finance/Meta/brand/legal |
| Before managed research operations | OD-03,04,07,08 | ethics/sensitive data/roles/compensation |
| Deferrable to approved later release | OD-19 | AI provider/policy; earlier only if AI scope moves |

All OD-01–20 remain OPEN; membership can overlap because decision timing has multiple consequences. Architecture planning may begin with documented assumptions, but listed architecture-boundary decisions prevent finalization.

| OD | Actual decision | Required before | Status |
| --- | --- | --- | --- |
| OD-01 | Final service catalog | Commercial implementation | OPEN |
| OD-02 | Actual pricing and rate cards | Commercial launch | OPEN |
| OD-03 | Research ethics and permitted services policy | Research launch | OPEN |
| OD-04 | Acceptance of sensitive participant datasets | Data architecture | OPEN |
| OD-05 | Data retention periods | Production data processing | OPEN |
| OD-06 | Business hours and SLA policy | Live inbox launch | OPEN |
| OD-07 | Initial employee and researcher roles | Identity configuration | OPEN |
| OD-08 | Researcher compensation model | Settlement implementation | OPEN |
| OD-09 | Discount and financial approval limits | Commercial launch | OPEN |
| OD-10 | Advance payment and cancellation policy | Billing launch | OPEN |
| OD-11 | Accounting and tax policy | Finance implementation | OPEN |
| OD-12 | Payment gateway selection | Online payment integration | OPEN |
| OD-13 | Meta Business account and API eligibility | Meta integration | OPEN |
| OD-14 | Production hosting provider and budget | Infrastructure deployment | OPEN |
| OD-15 | PostgreSQL hosting configuration | Infrastructure deployment | OPEN |
| OD-16 | R2 bucket and access configuration | Storage implementation | OPEN |
| OD-17 | Backup RPO/RTO confirmation | Production launch | OPEN |
| OD-18 | Transactional email provider | Notification integration | OPEN |
| OD-19 | Approved AI providers and processing policies | AI implementation | OPEN |
| OD-20 | Final company branding and legal content | Website launch | OPEN |

Source conflicts: CAD zero-padding; incomplete historical Phase 03/ADRs; AC packaging IDs; double-entry foundation versus basic billing/R2-accounting wording (reconciled as R0 invariant + R1 minimum + R3 advanced, owner approval still required); legacy technology/tenant/mobile/marketplace/HR scopes versus current baseline; legacy measurable targets versus current NFR evidence standards.

### Legacy individual-requirement reconciliation

Classification: **RETAINED** (same intent), **PARTIAL/EXPANDED**, **CONFLICT**, **POTENTIAL OMISSION**, **SUPERSEDED TECHNICAL MANDATE**, **OUT OF CURRENT SCOPE—OWNER REVIEW**. Only true requirement IDs are included; `BG`, `BP`, `UC`, risks and headings are inventoried separately and not counted as requirements.

| Legacy source / ID | Precise statement/reference | Current mapping | Relationship / disposition | Owner decision |
| --- | --- | --- | --- | --- |
| BRD BR-AUTH-01–06 | RBAC, login/session/admin lifecycle, Google SSO, 2FA | RB-01; FR001-002 | retained/expanded; SSO potential omission | SSO timing |
| BRD BR-CRM-01–06 | customer 360/interactions/pipeline/follow-up/client support portal | RB-11/12/22; FR017-023/036 | retained except support tickets | support/dispute scope |
| BRD BR-ORD-01–06 | order states/project/notifications/versioned delivery/revisions/SLA | RB-17/18/21/26; FR029-035/043 | retained/expanded | revision policy |
| BRD BR-PM-01–06 | project tasks/assignment/Kanban/time/workload/Gantt | RB-18/20; FR030-032 | partial/expanded; views are design details | R2 view scope |
| BRD BR-HR-01 | employee profile/salary/doc/performance | no direct current employee HR module | OUT OF CURRENT SCOPE | legacy-scope decision |
| BRD BR-HR-02 | leave request/approval | none | OUT OF CURRENT SCOPE | legacy-scope decision |
| BRD BR-HR-03 | attendance check-in/out | none | OUT OF CURRENT SCOPE | legacy-scope decision |
| BRD BR-HR-04 | attendance-based payroll/payslip | none; settlement differs | CONFLICT/POTENTIAL OMISSION | payroll decision |
| BRD BR-HR-05 | employee self-service portal | RB-22 is client/researcher only | OUT OF CURRENT SCOPE | employee portal decision |
| BRD BR-HR-06 | Bangladesh payroll rules | none | OUT OF CURRENT SCOPE | legal/payroll decision |
| BRD BR-HR-07 | performance appraisal | none | OUT OF CURRENT SCOPE | performance decision |
| BRD BR-FIN-01–07 | invoices, income/expense, gateways, receipts, statements, FX, profitability | RB-23/24/29; FR038-042/048 | retained/expanded; gateway/FX policy open | OD-11/12 |
| BRD BR-RES-01–04 | research lifecycle/templates/sources/QA | RB-18/19/21; FR027/030-035 | partial/expanded | ethics/method policy |
| BRD BR-RES-05–06 | AI proposal/literature assistant | RB-28; FR046-047 | retained later | OD-19 |
| BRD BR-NOT-01–04 | event/realtime/email preference/internal chat | RB-13/26; FR022-023/043 | retained | OD-06/18 |
| BRD BR-KB-01–03 | searchable versioned access-scoped organizational KB | RB-28; FR047 | retained later; organizational KB emphasis | confirm R4/R5 scope |
| BRD NFR-01–10 | uptime/performance/scale/security/usability/mobile/integrity/maintainability/multitenancy/localization | NFR001-030 | mixed; mobile/multitenancy conflict | thresholds/tenant/mobile decisions |
| BRD BRU-ORD-01–04 | assignment gate, QA delivery, revision cap, cancellation/refund | CR/FR029-040 | retained intent; exact rules need owner | commercial policies |
| BRD BRU-FIN-01–04 | finance role, BDT5000 approval, payroll confirmation, document evidence | RB-23/24/30 | first/fourth potential; payroll out; fixed threshold unapproved | finance/payroll policy |
| BRD BRU-HR-01–03 | leave timing/team cap/salary field access | none | OUT OF CURRENT SCOPE | HR decision |
| BRD SEC-01–09 | TLS/bcrypt/API auth/rate/audit/encryption/file scan/GDPR/tenant isolation | NFR001-005/021/030 | retained except bcrypt/tenant specifics | algorithm/tenant decision |
| BRD SAAS-01–06 | multitenancy/plans/recurring billing/branding/white-label/metering | no current approved tenant product | CONFLICT—do not add | business-model decision |
| SRS FR-AUTH-001–012 | registration/OTP/JWT/OAuth/reset/policy/lock/2FA/session revoke | RB-01; FR001 | retained outcomes; Redis/JWT mandates superseded | auth methods |
| SRS FR-RBAC-001–006 | hierarchy/custom roles/API+UI/ownership/immediate change | RB-01; FR002 | retained outcomes; NestJS decorators/tenant mandate superseded | OD-07/tenant |
| SRS FR-MKT-001–012 | open service marketplace/search/tier/review/wishlist/promotions | RB-14/03 | catalog elements partial; open marketplace CONFLICT | marketplace decision |
| SRS FR-ORD-001–012 | checkout/order/delivery/revision/cancel/dispute/receipt | RB-17/21/24 | managed-order intent retained; open checkout/dispute potential omission | commercial model |
| SRS FR-PM-001–013 | projects/tasks/views/time/Gantt/R2/chat/audit/order bridge | RB-18/20/06/13/30 | retained outcomes; libraries superseded | R2 detail scope |
| SRS FR-RES-001–012 | methods/citations/datasets/collab/budget/AI/IRB/publication | RB-19/21/28 | core retained; IRB/publication POTENTIAL OMISSION | OD-03/04 |
| SRS FR-CRM-001–008 | client/pipeline/deal/interactions/LTV/follow-up/segments/proposals | RB-11/12/16/29 | retained | none beyond ODs |
| SRS FR-HR-001–008 | employee/leave/attendance/payroll/payslip/performance/onboarding/reports | none | OUT OF CURRENT SCOPE | HR suite decision |
| SRS FR-FIN-001–010 | invoice/gateways/webhook/expense/reports/FX/tax/reminder/refund | RB-23/24/26/29 | retained/expanded; exact gateways/tax open | OD-10–12 |
| SRS FR-CLI-001–005 | client portal/orders/invoices/messages/download/white-label | RB-22 | core retained; white-label conflict | white-label decision |
| SRS FR-EMP-001–005 | employee tasks/HR/profile/time | RB-20 only researcher workforce | partial/out-of-scope HR | employee scope |
| SRS FR-NOT-001–008 | realtime/email/push/preferences/persistence/SMS/templates | RB-26 | retained outcomes; Flutter/FCM/SMS potential scope | channel decision |
| SRS FR-KB-001–004 | hierarchical searchable versioned rated KB | RB-28; FR047 | retained later | knowledge scope |
| SRS FR-ADM-001–005 | tenant admin/analytics/settings/disputes/audit | RB-30/29/02 | audit/settings retained; tenant/dispute conflict | tenant/support decision |
| SRS NFR-PERF-001–008 | exact latency/web-vitals/socket/upload/email targets | NFR010/016/023 | measurable candidates, not current approved thresholds | approve targets |
| SRS NFR-SCAL-001–006 | users/tenants/orders/storage/RPS tiers | NFR011/029 | tenant-specific conflict; targets unapproved | approve model/targets |
| SRS NFR-AVAIL-001–006 | SLA/maintenance/RTO/RPO/backups/gateway failover | NFR012-014 | retained outcomes; exact targets/gateway unapproved | OD-12/17 |
| SRS NFR-SEC-001–008, SEC-001–009 | TLS/bcrypt/encryption/rate/OWASP/scan/CSP/PT/validation/CSRF/secrets/sudo/dependency/payment | NFR001-005/021/025/028 | retained outcomes; technology mandates superseded | approve standards |
| SRS NFR-UX-001–005 | WCAG2.1/responsive/onboarding/errors/i18n | NFR015-017 | retained/updated WCAG2.2 AA | approve UX metrics |
| SRS NFR-MAINT-001–005 | coverage/OpenAPI/lint/deploy time | NFR018-020/028 | evidence targets need approval | approve thresholds |

Legacy technology mandates (NestJS, Prisma, Redis, BullMQ, bcrypt, Socket.IO, Flutter and named libraries/providers) are **SUPERSEDED AS MANDATES** by provider-independent/modular Next.js direction unless separately approved. Native mobile, multi-tenant SaaS, white-label, open marketplace, employee HR/payroll/performance, support/disputes, and explicit IRB/publication requirements are owner-review items, not current requirements.

## 43. Recommendations for Phase 05 Architecture

After owner/independent review only, Phase 05 should define logical boundaries, threat model, data ownership, financial invariants, integration/outbox/jobs, storage policy, migration/rollback, acceptance evidence and deployment/DR topology. It must preserve reusable Next.js patterns and use additive migration. It must not silently adopt legacy HR/SaaS/marketplace/mobile/technology mandates. This is a recommendation list, not Phase 05 approval or physical schema/design.

## 44. Command Execution and Verification Log

Commands are recorded at reproducible command-family level; long inline PowerShell expressions are not falsely reconstructed beyond retained transcript.

| Executed command | Purpose | Exit/result | Side effect |
| --- | --- | --- | --- |
| `Get-Content -LiteralPath <Phase-04.04-R attachment> -Raw -Encoding UTF8` | read correction authority | 0; complete | none |
| `rg -n "^## |^### |...issue IDs..." <three reports>` | locate structures/historical IDs | 0 | none |
| `Get-Content RB_PROJECT... | Select-Object -Skip ...` | read actual 25-issue/API/DB tables | 0 | none |
| `Get-ChildItem .. -Filter 'RBOP-*.html'` | locate legacy sources | 0; BRD/SRS found | none |
| `rg -n -o "<legacy ID regex>" <BRD> <SRS>` | separate identifiers/families | 0 | none |
| `Get-Content <BRD/SRS> | HtmlDecode(tag-stripped requirement lines)` | read identifiable legacy requirement statements | 0 | none |
| `Get-Content RB_REQUIREMENTS_BASELINE/08...,04...,09... -Raw` | release/modules/legacy baseline | 0 | none |
| `rg -n "IMP-00|ACT-01|HC-01" <original/resume prompts>` plus bounded `Get-Content` | restore exact dictionaries | 0 | none |
| deterministic `Get-ChildItem` + `Get-FileHash -Algorithm SHA256` manifest script | pre-integrity | 0; 99 / `989e...7028` | none |
| PowerShell extraction of FR/NFR baseline rows | generate individual trace rows | 0 | none |
| `apply_patch` calls | create only v3 incrementally | success | v3 created/updated |
| first post-hash attempt using invalid positional `Get-FileHash SHA256` | attempted integrity | shell 0 but binding errors; output rejected | none |
| corrected post script with `$ErrorActionPreference='Stop'` and `-Algorithm SHA256` | final integrity | 0; exact pre/post match | none |

Historical commands from earlier audits are not claimed as re-executed. Runtime/API/database observations are cited as prior verified evidence where applicable. No build/test/migration/seed/provider/Git/deploy command ran.

## 45. Audit Limitations

- Phase 03.01–03.11 and ADR-001–222 are incomplete; Phase 03.12 is a normalized recovery.
- Legacy reconciliation is precise at family/requirement-ID level but condensed: every high-risk scope family and actual IDs/ranges are represented; this report does not reproduce all HTML wording. Use cases, risks and headings are intentionally not counted as requirements.
- No fresh dependency advisory, `npm ls`, build warning, authenticated action, mutation, security exploit, WCAG/browser/load, provider sandbox, backup/restore or failure-isolation test was performed.
- Runtime and DB observations cited from the original audit/v2 are historical evidence unless explicitly re-observed; production topology/provider controls are unknown.
- Financial sequencing is requirements reconciliation only; physical ledger/schema and policy values remain unapproved.
- Confidence does not convert missing execution evidence into pass/fail.

## 46. Final Repository Integrity Verification

Using the exact section 4 algorithm and exclusions, post-audit scope is **99 protected files** and aggregate is `989e91928324a52fc62284f0ebd65c97b0713c753ad22a975c3159569ce37028`, exactly matching pre-audit. Secret-bearing `.env` hash remained `999dd2e386ee688f8b9873ab894396cbe6c4446d5f4cea87007829fcdeb22f0d`; no value was printed. Original audit, v1, v2 and baseline manifest hashes remained exact. Legacy BRD/SRS remained outside repository scope; observed hashes are respectively `a02be51a2fe8db8097175440c27064ffd740dc0180238047b8067a521f661cc1` and `df9e7b8d4819bcdbc15598e2732316c93c4abe860b2aeade7f206ce1f6d67be5`.

Only v3 is excluded as the authorized new artifact. Unexpected side effects: **none**. The failed hash command produced errors only and no write.

## 47. Independent Architect Handover Summary

### Independent Review Correction Register

| IR | Original problem | Correction performed / evidence | Affected sections | Revised result | Remaining limitation | Status |
| --- | --- | --- | --- | --- | --- | --- |
| IR-01 | v2 changed issue IDs/meanings | restored actual 25 from original table; source paths/current states | 30 | 3H/10M/7L/5I; 23 open/2 not reverified | no fresh advisories/npm ls | CORRECTED |
| IR-02 | contradictory totals | recalculated entry/module/gap/AC/R1 totals | 1,8-12,32-41 | all headline/detail totals align | classifications remain evidence-based judgment | CORRECTED |
| IR-03 | ACT/IMP redefined | exact dictionaries restored; primary/secondary treatments | 2,9,38 | canonical semantics | none | CORRECTED |
| IR-04 | releases renamed | exact R0–R5 restored; gap min/full releases | 7,38-40 | approved roadmap | owner release-conflict approval | CORRECTED |
| IR-05 | finance deferred wholesale | R0 balanced foundation, R1 billing, R3 advanced/settlement | 25,38-40 | no ledger-lite | OD-08/10/11/12 | OWNER DECISION REQUIRED |
| IR-06 | incomplete R1 matrix | rebuilt actual 23 capabilities + prerequisites | 40 | 0 ready/23 blockers | external prerequisites/ODs | CORRECTED |
| IR-07 | unexecuted tests called failures; AC31 weakened | individual 40-row evidence classification | 41 | 0 pass/6 partial/31 not satisfied/3 N | future tests | CORRECTED |
| IR-08 | gaps lacked evidence fields/release lineage | 40 enriched rows, meanings retained | 38-39 | 9/25/4/2 priority | absence searches static | CORRECTED |
| IR-09 | HC dictionary/details wrong | 20 findings with exact classes/ownership/edit controls | 14 | protected invariants distinguished | line precision partly symbol-level | CORRECTED |
| IR-10 | legacy only family-level | actual requirement families/IDs/statements mapped; high-risk items individual | 42 | retained/conflict/omission/superseded separated | condensed ranges, not verbatim row for every HTML requirement | PARTIALLY CORRECTED |
| IR-11 | grouped/incomplete report | restored 48 sections; individual FR/NFR/BW/AC/OD and inventories/log | 1-48 | self-contained corrected audit | CR/CAD compact explicit indices; no physical design | CORRECTED |
| IR-12 | inconsistent integrity exclusions | fresh 99-file deterministic scope incl `.env` hash; exact post match | 4,44,46 | integrity verified within scope | vendor/build/storage excluded | CORRECTED |

Architect handover: current product is a bilingual marketing/inquiry app, not the target OS. Preserve useful UI/validation/transaction patterns; replace incompatible IAM/storage; build missing bounded capabilities incrementally. R0 must precede R1 operations. No target module is fully verified and no R1 capability is fully launch-ready. Legacy scope and financial policies require explicit owner governance.

## 48. Final Conclusion

**AUDIT CORRECTION COMPLETED WITH DOCUMENTED LIMITATIONS.** v3 corrects the material v2 reconciliation defects while preserving all sources. IR-01/02/03/04/06/07/08/09/11/12 are CORRECTED; IR-05 requires owner decision; IR-10 is PARTIALLY CORRECTED because the legacy register uses precise condensed ranges rather than reproducing every HTML row. This report does not independently approve Phase 04, begin Phase 05 or authorize remediation. Await independent architect review and explicit business-owner approval.
