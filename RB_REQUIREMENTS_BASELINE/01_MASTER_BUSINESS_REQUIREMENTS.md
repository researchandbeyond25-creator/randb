# R&B OS — Unified Master Business Requirements Baseline v1.0

Project: Research & Beyond Operating System

Phase 03.12 — approved by owner in subsequent Phase 04 authorization.

Packaging note: recovered from the original conversation response, normalized into Markdown and consolidated registers. Not a byte-for-byte transcript of all 37 sections; UI illustrations and repeated prose omitted. Exact enumerated requirement texts retained. No new business approval implied. Technical proposals remain proposals. No development authorized.

## Business scope and architecture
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

## Canonical modules, ownership and relationships
# Module and entity register

Logical inventory only; physical schema and exact constraints remain Phase 05 work.

| ID | Module | Responsibility |
| --- | --- | --- |
| RB-01 | Identity & Access Management | Accounts, authentication, RBAC, sessions |
| RB-02 | Business Configuration | Company, departments, settings, policies |
| RB-03 | Public Website | Homepage, services, public pages |
| RB-04 | CMS & Visual Builder | Content, layouts, templates, revisions |
| RB-05 | SEO & Publishing | Metadata, sitemap, schema, redirects |
| RB-06 | Storage & Document Center | R2 files, metadata, versions, access |
| RB-07 | Integration Center | Providers, credentials, webhooks, sync |
| RB-08 | Marketing & Advertising | Campaigns, ads, assets, budgets |
| RB-09 | Tracking & Attribution | UTMs, conversion events, touchpoints |
| RB-10 | Form & Landing Page Management | Dynamic forms, campaign pages |
| RB-11 | CRM & Customer Management | Contacts, organizations, clients |
| RB-12 | Lead & Sales Management | Leads, qualification, opportunities |
| RB-13 | Communication Center | Guest chat, live inbox, conversations |
| RB-14 | Service Catalog | Services, categories, variants, packages |
| RB-15 | Commercial & Pricing Engine | Rates, discounts, costing, rules |
| RB-16 | Quotation & Proposal | Assessment, quotation, approval |
| RB-17 | Contracts & Orders | Agreements, commercial orders, changes |
| RB-18 | Research Project Management | Projects, milestones, deadlines |
| RB-19 | Research Workflow Management | Tasks, methods, datasets, execution |
| RB-20 | Workforce & Resource Management | Staff, researchers, assignments, time |
| RB-21 | Quality & Delivery Management | Reviews, revisions, approvals, delivery |
| RB-22 | Client & Researcher Portals | Dedicated role-based workspaces |
| RB-23 | Finance & Accounting | Accounts, journal, expenses, ledger |
| RB-24 | Billing & Payments | Invoices, collections, refunds |
| RB-25 | Workforce & Partner Settlement | Researcher fees, payables, settlements |
| RB-26 | Notification & SLA | Alerts, reminders, escalation |
| RB-27 | Automation & Workflow Builder | Events, triggers, actions, approvals |
| RB-28 | AI Intelligence | Providers, assistants, prompts, knowledge |
| RB-29 | Analytics & Business Intelligence | KPIs, reports, dashboards |
| RB-30 | Security, Audit & System Operations | Privacy, logs, backup, monitoring |

## Canonical ownership
| Entity | Owner | Consumers |
| --- | --- | --- |
| User account | Identity | All portals |
| Guest identity | Identity | CRM, communication |
| Contact | CRM | Sales, finance, projects |
| Organization | CRM | Commercial, finance |
| Lead | Lead Management | Marketing, CRM |
| Opportunity | Sales Management | Commercial |
| Conversation | Communication | CRM, portals |
| Message | Communication | Notifications, AI |
| Service | Service Catalog | Website, pricing, research |
| Form definition | Form Management | CRM, CMS, research |
| Campaign | Marketing | Attribution, BI |
| Attribution record | Tracking | CRM, finance, BI |
| Pricing rule | Pricing Engine | Quotation |
| Quotation | Quotation Module | CRM, commercial |
| Agreement | Contracts | Finance, research |
| Commercial order | Contracts & Orders | Finance, projects |
| Research project | Project Management | Portals, finance |
| Research task | Research Workflow | Workforce |
| Researcher profile | Workforce | Projects, settlement |
| Dataset version | Research Workflow | Storage, quality |
| Quality review | Quality Management | Project, delivery |
| Deliverable | Quality & Delivery | Client portal |
| Invoice | Billing | Client portal, accounting |
| Payment | Billing & Payments | Accounting, commercial |
| Journal entry | Accounting | Financial reporting |
| Settlement | Workforce Settlement | Finance, researcher portal |
| File record | Storage | All authorized modules |
| Notification | Notification Engine | All modules |
| Workflow execution | Automation | All modules |
| AI request | AI Gateway | Authorized business modules |
| Audit event | Security & Audit | All modules |
| Metric definition | BI | All dashboards |

## Logical entities
| Group | Entities |
| --- | --- |
| Identity | Users, credentials, sessions, roles, permissions, role assignments, guest identities, identity links |
| Organization | Departments, teams, business settings, policies, business calendars |
| CRM | Contacts, contact methods, organizations, organization units, relationships, client accounts |
| Sales | Leads, qualifications, assignments, opportunities, pipelines, stages, activities, follow-ups |
| Communication | Conversations, participants, messages, attachments, assignments, read receipts |
| Marketing | Accounts, campaigns, ad sets, ads, insights, budgets, assets |
| Attribution | Touchpoints, attribution records, tracking events, conversion dispatches |
| Forms | Form definitions, versions, fields, mappings, submissions |
| Website | Pages, page versions, sections, components, templates, navigation |
| SEO | SEO metadata, redirects, structured data configuration, indexing rules |
| Services | Categories, services, versions, variants, packages, add-ons |
| Pricing | Rate cards, rules, rule versions, cost estimates, promotions |
| Commercial | Assessments, quotations, quotation versions, approvals, acceptances |
| Contracts | Agreements, versions, signatures, orders, amendments, change requests |
| Projects | Projects, project members, milestones, project history |
| Research | Workflows, tasks, dependencies, datasets, dataset versions, analysis records |
| Workforce | Researcher profiles, skills, availability, assignments, timesheets, compensation rules |
| Quality | Review templates, reviews, findings, revision requests, deliverables |
| Finance | Chart of accounts, journal entries, journal lines, accounting periods |
| Billing | Invoices, invoice items, payments, allocations, refunds, credit notes |
| Settlement | Payables, researcher earnings, settlement batches, settlement records |
| Storage | Files, versions, entity links, access grants, scan results |
| Integration | Providers, connections, credentials, capabilities, sync runs, webhooks |
| Infrastructure | System events, event outbox, background jobs, execution attempts |
| Notification | Templates, preferences, notifications, delivery attempts, SLA instances |
| Automation | Workflows, versions, nodes, edges, executions, approvals |
| AI | Providers, models, prompts, knowledge sources, requests, usage, evaluations |
| Analytics | Datasets, metric definitions, dashboards, reports, snapshots |
| Governance | Audit events, consent records, retention policies, incidents, deletion requests |

## Proposed cardinalities
| Relationship | Cardinality |
| --- | --- |
| Contact → Leads | One-to-many |
| Contact ↔ Organizations | Many-to-many |
| Lead → Opportunities | One-to-many |
| Opportunity → Quotations | One-to-many |
| Quotation → Versions | One-to-many |
| Accepted quotation version → Order | Controlled, idempotent conversion |
| Order → Research projects | One-to-many |
| Order → Invoices | One-to-many |
| Project → Milestones | One-to-many |
| Project → Tasks | One-to-many |
| Project ↔ Researchers | Many-to-many |
| Project → Dataset versions | One-to-many |
| Project → Deliverables | One-to-many |
| Invoice ↔ Payments | Many-to-many through allocations |
| Journal entry → Journal lines | One-to-many |
| Conversation → Messages | One-to-many |
| File ↔ Authorized business records | Controlled entity relationships |

## Functional requirements
| ID | Requirement |
| --- | --- |
| FR-001 | Central identity, account lifecycle, login, recovery, MFA |
| FR-002 | Role, permission and record-level access |
| FR-003 | Guest identity and secure account conversion |
| FR-004 | Dynamic company, department and business settings |
| FR-005 | Bilingual public website |
| FR-006 | Dynamic pages, content, navigation and templates |
| FR-007 | Visual Builder, responsive layouts and publishing |
| FR-008 | Technical SEO and editorial SEO |
| FR-009 | Central R2 storage and PostgreSQL file records |
| FR-010 | File security, access, versioning and retention |
| FR-011 | Provider-independent integration framework |
| FR-012 | Facebook and Meta account connection |
| FR-013 | Lead Ads ingestion and campaign synchronization |
| FR-014 | Pixel, CAPI and conversion deduplication |
| FR-015 | Marketing attribution and campaign reporting |
| FR-016 | Dynamic forms and campaign landing pages |
| FR-017 | Contact and organization management |
| FR-018 | Customer relationships and Customer 360 |
| FR-019 | Lead inbox, qualification and assignment |
| FR-020 | Configurable sales pipelines and opportunities |
| FR-021 | Follow-ups, activities, notes and segmentation |
| FR-022 | Live messaging and central communication inbox |
| FR-023 | Agent assignment, presence and conversation history |
| FR-024 | Service catalog, packages, variants and add-ons |
| FR-025 | Pricing rules, rate cards and negotiated pricing |
| FR-026 | Cost estimation, discount and margin approval |
| FR-027 | Technical assessment and requirement collection |
| FR-028 | Quotation, proposal, versioning and acceptance |
| FR-029 | Contracts, orders and commercial amendments |
| FR-030 | Research project creation and lifecycle |
| FR-031 | Milestones, tasks and workflow templates |
| FR-032 | Researcher assignment and resource capacity |
| FR-033 | Dataset management and research reproducibility |
| FR-034 | Quality review, revisions and research integrity |
| FR-035 | Secure deliverable release and client acceptance |
| FR-036 | Client portal and self-service operations |
| FR-037 | Researcher portal and assigned work management |
| FR-038 | Financial accounts and double-entry accounting |
| FR-039 | Invoice, payment, allocation and reconciliation |
| FR-040 | Expenses, refunds and credit adjustments |
| FR-041 | Researcher compensation and settlement |
| FR-042 | Profitability, receivables and payables |
| FR-043 | Central notification and SLA escalation |
| FR-044 | Business events and durable background jobs |
| FR-045 | Visual automation and human approval |
| FR-046 | AI provider, model and prompt management |
| FR-047 | Knowledge base and AI-assisted operations |
| FR-048 | KPI registry, analytics and reporting |
| FR-049 | Privacy, consent, retention and audit |
| FR-050 | Backup, recovery, monitoring and system administration |

## Non-functional requirements
| ID | Category | Required standard |
| --- | --- | --- |
| NFR-001 | Security | Server-side authentication and authorization |
| NFR-002 | Session management | Revocable sessions and secure cookies |
| NFR-003 | Privacy | Data minimization and consent controls |
| NFR-004 | Encryption | Secure transport and protected sensitive data |
| NFR-005 | File security | Upload limits, validation and quarantine |
| NFR-006 | Data integrity | Database constraints and transactions |
| NFR-007 | Financial integrity | Balanced, traceable accounting records |
| NFR-008 | Reliability | Durable events and background jobs |
| NFR-009 | Idempotency | Safe duplicate request handling |
| NFR-010 | Performance | Efficient queries, caching and pagination |
| NFR-011 | Scalability | Horizontal application scaling readiness |
| NFR-012 | Availability | Monitoring and failure recovery |
| NFR-013 | Backup | Automated database and object recovery strategy |
| NFR-014 | Disaster recovery | Verified restore and recovery procedures |
| NFR-015 | Accessibility | WCAG 2.2 AA target for applicable interfaces |
| NFR-016 | Responsiveness | Desktop, tablet and mobile support |
| NFR-017 | Localization | Bangla and English support |
| NFR-018 | Maintainability | Modular code and documented boundaries |
| NFR-019 | Testability | Unit, integration and end-to-end tests |
| NFR-020 | Observability | Structured logs, metrics and alerts |
| NFR-021 | Auditability | Actor, operation, timestamp and change history |
| NFR-022 | Configuration | Versioned, validated business settings |
| NFR-023 | Compatibility | Supported browser and API compatibility |
| NFR-024 | SEO | Crawlable published content and metadata |
| NFR-025 | Integration resilience | Retry, rate limit and failure handling |
| NFR-026 | AI safety | Privacy, authorization and human review |
| NFR-027 | Research integrity | Reproducible analysis and ethical operations |
| NFR-028 | Deployment safety | Controlled migration and rollback |
| NFR-029 | Cost management | Infrastructure and API usage visibility |
| NFR-030 | Data lifecycle | Retention, archive, export and deletion |

## Business workflows
| ID | Requirement |
| --- | --- |
| BW-01 | Facebook Lead → CRM |
| BW-02 | Website Visitor → Guest Conversation |
| BW-03 | Guest → Verified Registered User |
| BW-04 | Lead → Qualified Opportunity |
| BW-05 | Opportunity → Technical Assessment |
| BW-06 | Assessment → Approved Quotation |
| BW-07 | Quotation → Agreement & Order |
| BW-08 | Order → Invoice & Payment Schedule |
| BW-09 | Verified Financial Readiness → Project Activation |
| BW-10 | Project → Researcher Assignment |
| BW-11 | Research Task → Output Submission |
| BW-12 | Output → Quality Review |
| BW-13 | Review Failure → Revision |
| BW-14 | Approved Deliverable → Client Release |
| BW-15 | Client Feedback → Revision Assessment |
| BW-16 | Scope Change → Commercial Amendment |
| BW-17 | Researcher Work → Compensation Approval |
| BW-18 | Approved Payable → Settlement |
| BW-19 | Payment Refund → Financial Adjustment |
| BW-20 | Project Closure → Archive & Retention |
| BW-21 | CMS Draft → Review → Publish |
| BW-22 | File Upload → Scan → Authorized Access |
| BW-23 | Business Event → Automation Execution |
| BW-24 | AI Request → Policy Check → Output Review |
| BW-25 | Business Records → KPI & Financial Reports |

## Proposed state machines
| Entity | Lifecycle |
| --- | --- |
| Lead | New → Assigned → Contacted → Qualified / Nurturing / Disqualified |
| Opportunity | Discovery → Assessment → Quotation → Negotiation → Won / Lost |
| Quotation | Draft → Approval → Sent → Accepted / Rejected / Expired |
| Agreement | Draft → Review → Approved → Executed → Terminated / Completed |
| Order | Pending → Confirmed → In Progress → Fulfilled / Cancelled |
| Project | Draft → Ready → Active → Review → Delivered → Closed |
| Task | Pending → Assigned → In Progress → Submitted → Approved |
| Quality review | Pending → Reviewing → Passed / Revision Required |
| Invoice | Draft → Issued → Partially Paid → Paid / Voided |
| Payment | Initiated → Pending → Verified / Failed / Reversed |
| Settlement | Pending → Reviewed → Approved → Paid |
| Conversation | Open → Assigned → Waiting → Resolved → Closed |
| Content | Draft → Review → Scheduled → Published → Archived |
| File | Pending → Quarantine → Clean / Rejected → Archived |
| Automation | Queued → Running → Waiting → Completed / Failed |

Exceptions, reopening, cancellation, dispute and partial failure remain to be finalized. Closed Won, Project Completed, Invoice Paid and Revenue Recognized are separate events.

## Consolidation rules
| ID | Conflict | Resolution |
| --- | --- | --- |
| CR-01 | Guest vs registered user | Separate identities with verified linking |
| CR-02 | IP-based customer identification | Secure guest token; IP only supporting signal |
| CR-03 | Contact vs client account | Contact is identity; client is business relationship |
| CR-04 | Lead vs opportunity | Independent lifecycle and relationship |
| CR-05 | Service price vs accepted quote | Accepted quote stores historical snapshot |
| CR-06 | Website content vs business records | CMS controls presentation; domain owns facts |
| CR-07 | Quotation vs order | Separate commercial entities |
| CR-08 | Order vs research project | One commercial order may create multiple projects |
| CR-09 | Project completion vs payment | Independent states |
| CR-10 | Revenue vs cash collected | Separate financial metrics |
| CR-11 | Researcher fee vs paid settlement | Approved payable and payment tracked separately |
| CR-12 | Module-specific file systems | Central storage and file metadata |
| CR-13 | Duplicate form builders | Central versioned form engine |
| CR-14 | Module-specific notifications | Central notification engine |
| CR-15 | Multiple approval engines | Shared approval infrastructure |
| CR-16 | Multiple background job systems | Central durable job framework |
| CR-17 | Module-specific AI integration | Central AI Gateway |
| CR-18 | Different KPI formulas | Canonical metric registry |
| CR-19 | Marketing tracking vs privacy | Consent-aware tracking and data minimization |
| CR-20 | Admin flexibility vs system security | Configurable business rules; enforced invariants |
| CR-21 | Automation vs domain validation | Automation invokes authorized domain operations |
| CR-22 | Archive vs permanent deletion | Separate retention and deletion lifecycle |
| CR-23 | Internal research vs external marketplace | R&B retains managed project ownership |
| CR-24 | Immediate launch vs full OS completion | Progressive release strategy |

## Architecture decisions
# Architecture decision register

## Approved business decisions (Phase 03.12)
| Decision | Status |
| --- | --- |
| Complete R&B Operating System | Approved |
| Facebook-first acquisition strategy | Approved |
| PostgreSQL database | Approved |
| Cloudflare R2 storage | Approved |
| Multi-platform integration | Approved |
| Hybrid advertising management | Approved |
| Unified Contact & Organization CRM | Approved |
| Flexible Hybrid Commercial Engine | Approved |
| Hybrid Managed Research Operations | Approved |
| Unified identity with dedicated portals | Approved |
| Accountless guest messaging | Approved |
| Integrated finance and settlement model | Approved |
| Hybrid CMS, Visual Builder & SEO | Approved |
| Secure modular cloud infrastructure | Approved |
| Hybrid automation, AI & BI | Approved |

## Proposed technical decision groups
| ID | Requirement |
| --- | --- |
| CAD-01 | Preserve suitable existing Next.js code |
| CAD-02 | Modular monolith architecture |
| CAD-03 | Central identity and revocable sessions |
| CAD-04 | Secure guest identity token |
| CAD-05 | Granular RBAC and record-level access |
| CAD-06 | Central R2 storage engine |
| CAD-07 | Provider-independent integration adapters |
| CAD-08 | Durable webhook processing |
| CAD-09 | Transactional event outbox |
| CAD-10 | PostgreSQL-based initial background jobs |
| CAD-11 | Versioned dynamic forms |
| CAD-12 | Central customer identity |
| CAD-13 | Configurable sales pipelines |
| CAD-14 | Versioned pricing engine |
| CAD-15 | Immutable accepted commercial snapshots |
| CAD-16 | Independent project and financial lifecycles |
| CAD-17 | Reproducible research data management |
| CAD-18 | Independent quality approval |
| CAD-19 | Double-entry accounting |
| CAD-20 | Central notification and SLA engine |
| CAD-21 | Visual workflow automation |
| CAD-22 | Provider-independent AI Gateway |
| CAD-23 | Permission-aware knowledge retrieval |
| CAD-24 | Canonical KPI and analytics registry |
| CAD-25 | Versioned CMS publishing |
| CAD-26 | Automated testing and CI/CD |
| CAD-27 | Additive migration and controlled rollback |
| CAD-28 | Central security and audit infrastructure |

Original ADR-001–222 exact text and status mapping is not fully available. Do not treat CAD IDs as replacements or all ADRs as approved. Detailed reconciliation pending.
## Priorities and dependencies
# Priority and dependency register
| Priority | Meaning | Scope |
| --- | --- | --- |
| P0 | Mandatory security and architectural foundation | Identity, RBAC, revocable sessions, PostgreSQL integrity, R2 storage, file security, audit, events, jobs, backups, tests, deployment safety, high-risk remediation |
| P1 | Facebook-first business launch | Website, basic CMS, SEO, landing pages, Facebook integration, Lead Ads, guest messaging, inbox, CRM, assignment, follow-up, basic catalog, quotation, billing, project tracking, reporting |
| P2 | Complete managed business operations | Advanced commercial engine, contracts, research workflow, resources, portals, QA, delivery, accounting, settlement, financial reporting |
| P3 | Advanced automation and expansion | Visual workflow builder, additional channels, advanced CMS, internal ads, AI, knowledge base, reporting, institutional contracts, partners |
| P4 | Future intelligence and large-scale growth | Predictive analytics, isolated statistical execution, forecasting, advertising optimization, dedicated analytics infrastructure |

## Releases (proposed)
| Release | Name |
| --- | --- |
| R0 | Secure Platform Foundation |
| R1 | Customer Acquisition & Core Operations |
| R2 | Managed Research Operations |
| R3 | Advanced Business Management |
| R4 | Intelligent Business Automation |
| R5 | Scalable Intelligence & Expansion |

## Dependencies
| Module | Principal dependencies |
| --- | --- |
| Identity | Database, security |
| Storage | Identity, database, R2 |
| Integration | Security, credentials, background jobs |
| Website | CMS, services, storage |
| CMS | Identity, storage, publishing |
| Marketing | Integration, tracking |
| CRM | Identity, database |
| Lead Management | CRM, forms, integration |
| Communication | Identity, CRM, notifications |
| Pricing | Service catalog, customer rules |
| Quotation | CRM, pricing, assessment |
| Contracts & Orders | Accepted quotation, approvals |
| Billing | Orders, commercial terms |
| Accounting | Financial transaction rules |
| Research Projects | Orders, readiness, identity |
| Research Workflow | Projects, services, storage |
| Workforce | Identity, project management |
| Quality | Research workflow, storage |
| Client Portal | Identity, CRM, commercial, projects |
| Researcher Portal | Identity, workforce, projects |
| Settlement | Workforce, approved compensation, finance |
| Automation | Events, jobs, domain action registry |
| AI | Security, integration, knowledge base |
| BI | Verified operational and financial records |

## Release 1 essential capabilities
- Professional bilingual website
- Verified company and service content
- Dynamic service pages
- Campaign landing pages
- Facebook Lead Ads integration
- Lead attribution
- Pixel/CAPI with appropriate privacy controls
- Accountless guest live chat
- Automatic guest identity
- Central admin inbox
- Incoming message notification
- Lead and customer management
- Agent assignment and follow-up
- Basic quotation management
- Basic invoice and payment records
- Basic research project tracking
- Secure R2 file storage
- PostgreSQL business records
- Role-based access and audit
- Basic business dashboard

Release 1 operational journey also includes agreement and controlled delivery. Advanced visual automation, AI research, predictive analytics, internal ad creation and partner portal are later. Security, privacy, file protection and financial integrity cannot be deferred. No coding batch assignment. Double-entry foundation vs R1 basic billing/R2 accounting sequencing requires clarification; do not silently resolve.
## Proposed measurable targets
| Metric | Target |
| --- | --- |
| Website LCP | ≤ 2.5 seconds at 75th percentile |
| Website INP | ≤ 200 ms at 75th percentile |
| Website CLS | ≤ 0.1 at 75th percentile |
| Normal live message delivery | Within 2 seconds |
| Incoming message notification | Within 5 seconds |
| Automatic acknowledgement | Within 10 seconds |
| Human response during business hours | Within 5 minutes |
| Unanswered message escalation | After 15 minutes |
| Production availability | Initial 99.9% monthly target |
| Database recovery point | Initial RPO target: 1 hour |
| Service recovery | Initial RTO target: 4 hours |

Targets require hosting budget, traffic profile, backup architecture and load testing.

## Acceptance criteria
| Packaging ID | Group | Original criterion | Status |
| --- | --- | --- | --- |
| AC-01 | Platform & Security | Central identity and revocable sessions work | NOT VERIFIED |
| AC-02 | Platform & Security | Role and record-level access cannot be bypassed | NOT VERIFIED |
| AC-03 | Platform & Security | Private files cannot be accessed without authorization | NOT VERIFIED |
| AC-04 | Platform & Security | Database and R2 recovery tests pass | NOT VERIFIED |
| AC-05 | Platform & Security | Critical and high-risk security findings are resolved or formally mitigated | NOT VERIFIED |
| AC-06 | Marketing & CRM | Authorized Facebook connection works | NOT VERIFIED |
| AC-07 | Marketing & CRM | Meta test leads enter CRM without duplication | NOT VERIFIED |
| AC-08 | Marketing & CRM | Campaign attribution is preserved | NOT VERIFIED |
| AC-09 | Marketing & CRM | Contact and organization relationships work | NOT VERIFIED |
| AC-10 | Marketing & CRM | Lead assignment and follow-up work | NOT VERIFIED |
| AC-11 | Guest & Communication | Guest can message without registration | NOT VERIFIED |
| AC-12 | Guest & Communication | Guest can securely recover the same conversation | NOT VERIFIED |
| AC-13 | Guest & Communication | Guest history can link to a verified account | NOT VERIFIED |
| AC-14 | Guest & Communication | Incoming messages appear in the central inbox | NOT VERIFIED |
| AC-15 | Guest & Communication | Notifications and SLA escalation work | NOT VERIFIED |
| AC-16 | Commercial | Service pricing and quotation calculations are correct | NOT VERIFIED |
| AC-17 | Commercial | Discount and margin approval rules work | NOT VERIFIED |
| AC-18 | Commercial | Accepted quotation versions remain immutable | NOT VERIFIED |
| AC-19 | Commercial | Order creation is idempotent | NOT VERIFIED |
| AC-20 | Commercial | Commercial changes preserve original agreements | NOT VERIFIED |
| AC-21 | Research Operations | Projects activate only after readiness checks | NOT VERIFIED |
| AC-22 | Research Operations | Researcher access is limited to assigned work | NOT VERIFIED |
| AC-23 | Research Operations | Dataset and analysis versions are traceable | NOT VERIFIED |
| AC-24 | Research Operations | Quality review and revision workflows work | NOT VERIFIED |
| AC-25 | Research Operations | Final delivery requires authorized approval | NOT VERIFIED |
| AC-26 | Finance | Invoices and payment allocations reconcile | NOT VERIFIED |
| AC-27 | Finance | Duplicate payment events do not duplicate collections | NOT VERIFIED |
| AC-28 | Finance | Posted accounting entries remain balanced | NOT VERIFIED |
| AC-29 | Finance | Refund and adjustment workflows preserve history | NOT VERIFIED |
| AC-30 | Finance | Researcher settlement matches approved compensation | NOT VERIFIED |
| AC-31 | Website & CMS | Bangla and English content render correctly | NOT VERIFIED |
| AC-32 | Website & CMS | Admin can manage approved website content | NOT VERIFIED |
| AC-33 | Website & CMS | Draft content is not publicly exposed | NOT VERIFIED |
| AC-34 | Website & CMS | SEO metadata, sitemap and redirects work | NOT VERIFIED |
| AC-35 | Website & CMS | Responsive and accessibility checks pass | NOT VERIFIED |
| AC-36 | Automation, AI & BI | Durable events survive controlled failures | NOT VERIFIED |
| AC-37 | Automation, AI & BI | Automation respects permissions and approval gates | NOT VERIFIED |
| AC-38 | Automation, AI & BI | AI privacy and budget limits are enforced | NOT VERIFIED |
| AC-39 | Automation, AI & BI | AI failure does not stop core business operations | NOT VERIFIED |
| AC-40 | Automation, AI & BI | Reports match verified business records | NOT VERIFIED |

## Outstanding decisions
| ID | Decision | Required before |
| --- | --- | --- |
| OD-01 | Final service catalog | Commercial implementation |
| OD-02 | Actual pricing and rate cards | Commercial launch |
| OD-03 | Research ethics and permitted services policy | Research launch |
| OD-04 | Acceptance of sensitive participant datasets | Data architecture |
| OD-05 | Data retention periods | Production data processing |
| OD-06 | Business hours and SLA policy | Live inbox launch |
| OD-07 | Initial employee and researcher roles | Identity configuration |
| OD-08 | Researcher compensation model | Settlement implementation |
| OD-09 | Discount and financial approval limits | Commercial launch |
| OD-10 | Advance payment and cancellation policy | Billing launch |
| OD-11 | Accounting and tax policy | Finance implementation |
| OD-12 | Payment gateway selection | Online payment integration |
| OD-13 | Meta Business account and API eligibility | Meta integration |
| OD-14 | Production hosting provider and budget | Infrastructure deployment |
| OD-15 | PostgreSQL hosting configuration | Infrastructure deployment |
| OD-16 | R2 bucket and access configuration | Storage implementation |
| OD-17 | Backup RPO/RTO confirmation | Production launch |
| OD-18 | Transactional email provider | Notification integration |
| OD-19 | Approved AI providers and processing policies | AI implementation |
| OD-20 | Final company branding and legal content | Website launch |

## Existing codebase and remediation
Historical audit: 11 major modules, 7 entities, 12 server actions, 2 explicit API endpoints, 7 verified features and 4 partial features. Preserve suitable Next.js App Router, strict TypeScript, PostgreSQL, bilingual website and UI; migrate services, inquiries/reference codes, attachments to R2, admin accounts, FAQs, settings and email notification. Verify testimonials. Historical 25 findings (0 critical, 3 high, 10 medium, 7 low, 5 informational); not fresh verification. Remediate SEC-01 dependency risks, SEC-02 upload memory, SEC-03 sessions, SEC-04 TLS, SEC-05 rate limiting, SEC-06 file validation, SEC-07 headers, BE-01 file consistency, DB-01 constraints, DB-02 settings transaction, DEVOPS-01 tests/CI, DEVOPS-02 local storage/process state, PERF-01 tracing warnings. Full original issue register in existing audit report.

## Governance
One approved batch at a time; scope and acceptance before implementation; preserve existing code where suitable; backup and migration plan before migration; no unapproved production mutation; isolated test DB/storage; no secrets in repository; detailed agent report and independent review; no unapproved commit/push/deployment; do not hide regressions; update requirements/architecture when scope changes. Phase 04 audit only. Phase 05 architecture not authorized.

## Traceability
Business objective → requirement ID → architecture decision → module/entity → batch → test case → evidence → release status. Detailed mapping pending audit and architecture. No overall completion percentage.
