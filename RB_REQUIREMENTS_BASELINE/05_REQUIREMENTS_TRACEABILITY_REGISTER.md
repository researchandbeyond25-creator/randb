# Requirements traceability register

Original baseline wording; code evidence, gap IDs, implementation and test mapping pending Phase 04. No inferred mapping is approved.

## Functional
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

## Non-functional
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

## Workflows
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

## Proposed technical decisions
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
