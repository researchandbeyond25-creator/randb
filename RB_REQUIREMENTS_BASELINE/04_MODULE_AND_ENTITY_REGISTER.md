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
