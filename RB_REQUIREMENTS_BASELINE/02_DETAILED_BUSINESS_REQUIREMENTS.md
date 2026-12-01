# Detailed business requirements — recovered consolidated scope

This is a derivative of Phase 03.12, not a verbatim recovery of Phase 03.01–03.11. Original detailed discovery documents and individual ADR texts remain pending. The following requirements are supported by the consolidated baseline.

## 03.01 Business vision
Full-scale integrated research consultancy OS, B2C and B2B. R&B retains client relationship, commercial agreement, project ownership, quality assurance and delivery; not an open marketplace. Internal employees, freelancers, consultants and partners.

## 03.02–03.03 Marketing and integration
Facebook-first, hybrid external/internal advertising, provider-independent multi-platform integration. Meta Business Portfolio, Page, ad account, Lead Ads, Pixel and CAPI at launch, subject to actual permission, verification and commercial terms. Central OAuth, tokens, webhook, rate limit, permissions and error handling. Attribution and consent-aware tracking; no assumption of external API eligibility. Messenger, Instagram and WhatsApp expansion; Google Analytics and Search Console launch; other advertising providers later.

## 03.04 CRM
Separate contacts, organizations, client accounts, leads and opportunities; independent lifecycles, many-to-many organization relationships, assignment, qualification, follow-up, Customer 360, notes and segmentation. Contact email change does not automatically change login credentials. Verified linking required.

## 03.05 Commercial
Catalog categories, variants, packages, add-ons; pricing rules, rate cards, negotiated prices, cost estimation, discount and margin approvals. Technical assessment, versioned quotation, acceptance, agreements, orders and amendments. Accepted quote stores historical snapshot. One order may create multiple projects. Order confirmation and payment are separate.

## 03.06 Research
Commercial readiness before activation; projects, milestones, tasks, dependencies, workflow templates, researcher assignment and capacity. Dataset and analysis versions traceable; independent QA, revisions, research integrity, authorized delivery and client acceptance. Researcher compensation and settlement separate. Sensitive participant data acceptance remains open.

## 03.07 Identity and communication
Accountless guest messaging is mandatory. First message creates server-generated guest identity and conversation; secure cryptographic token and first-party cookie recognize returning guest. IP alone is not identity or authentication. Device change or cleared browser data requires verified recovery. Guest identity, CRM contact and registered user are distinct. Later verified registration links history. Central inbox, real-time delivery, unread counts, assignment, typing, delivery status, history, notes, attachments, quick replies, search, human takeover and SLA escalation. Persist messages before recovery after reconnect. Meta lead submission is not a Messenger conversation. Shared identity/backend for Admin OS, Client Portal, Researcher Portal and future Partner Portal. Multiple roles; Own, Assigned, Team, Department, Organization, Project or Global scope; server-side record authorization.

## 03.08 Finance
Central financial source of truth. Chart of accounts, journals, ledger, invoices, schedules, credit notes, manual/integrated collection, reconciliation, expenses, payables, settlements, refunds, approvals and accounting periods. P&L, balance sheet, cash flow, receivables, project/service/client/campaign profitability. Posted entries corrected by reversal/adjustment, not arbitrary edit/delete. Contract value, invoiced amount, collected cash and recognized revenue distinct. Tax and recognition policies require professional validation. Money not floating point.

## 03.09 CMS and SEO
Bilingual website; dynamic branding, theme, header/footer/navigation, homepage, services, landing pages, editorial content, media, forms, localization, SEO, sitemap, robots, redirects, publishing, revision and rollback. Verified testimonials and policies. Builder controls presentation; service, price and CRM facts remain in their domains. No builder changes to authentication, payment verification or security policy. Admin controls business configuration, not security enforcement, encryption, database/accounting invariants, upload enforcement, webhook signatures, audit integrity or migrations.

## 03.10 Data, security and infrastructure
PostgreSQL structured records and R2 objects. File metadata: ID, original filename, object key, MIME, size, checksum, owner, related entity, classification, scan status, version, retention. Reconcile orphan objects and missing objects. Separate private research files from public media. Classification: Public, Internal, Confidential, Restricted, Highly sensitive, System secret. Stable IDs, timestamps, foreign keys, unique/check constraints, transactions and idempotency. Modular monolith proposed, preserve suitable Next.js, shared infrastructure, durable events/jobs, monitoring, backup, recovery, testing and deployment safety. Hosting provider/budget and RPO/RTO confirmation remain open.

## 03.11 Automation, AI and BI
Canonical event naming domain.entity.action. Shared automation invokes authorized domain operations; cannot bypass project readiness, payment or contract validation. Central AI gateway; support drafts, sales summaries, commercial drafts, human-reviewed research assistance, authorized document extraction, marketing/CMS drafts and permission-aware executive analysis. Provider routing, budget, audit, evaluation and privacy. AI cannot independently approve financial transactions, research results, commercial commitments or final deliverables. Core OS remains functional without AI. Canonical KPI definitions across dashboards.

## Source limitations
No original detailed requirement IDs or individual ADR text invented. See 03, 05, 06, 07 and 08 registers for consolidated source wording. Detailed reconciliation remains pending.
