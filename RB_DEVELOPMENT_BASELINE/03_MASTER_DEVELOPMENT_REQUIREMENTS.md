# Phase 06 — Development requirements
All original FR-001–050, NFR-001–030, BW-01–25, CR-01–24, CAD-001–028, OD-01–20 and 40 acceptance criteria remain in RB_REQUIREMENTS_BASELINE. No renumbering. Consult detailed source before each batch.
## Functional workstreams
FR-001–003 IAM; 004 configuration; 005–008 website/CMS/SEO; 009–010 storage; 011–016 integration/marketing/forms; 017–021 CRM/sales; 022–023 communication; 024–029 commercial; 030–035 research; 036–037 portals; 038–042 finance; 043 notification; 044–045 events/automation; 046–047 AI/knowledge; 048 analytics; 049–050 security/operations.
## Engineering standards
- ENG-01: Strict TypeScript
- ENG-02: Runtime input validation
- ENG-03: Server-side authorization
- ENG-04: Parameterized SQL
- ENG-05: Transaction-safe operations
- ENG-06: Versioned migrations
- ENG-07: No exposed secrets
- ENG-08: Structured error handling
- ENG-09: Sensitive-action audit
- ENG-10: Idempotency
- ENG-11: Reusable UI
- ENG-12: Responsive accessibility
- ENG-13: Bilingual support
- ENG-14: Automated regression tests
- ENG-15: Migration and rollback planning
- ENG-16: Permission-aware files
- ENG-17: Safe admin configuration
- ENG-18: No fabricated production data
- ENG-19: Dependency/security verification
- ENG-20: Batch-specific acceptance evidence
## Targets (not measured or guaranteed)
LCP <=2.5s, INP <=200ms, CLS <=0.1 at p75; live messages <=2s, notifications <=5s under normal load; acknowledgment <=10s; availability 99.9%; RPO 1h/RTO 4h; WCAG 2.2 AA. Infrastructure targets subject to OD-14/15/17. API validation, scoped authorization, pagination, rate limiting, idempotency and standardized errors where applicable.
## Batch specification contract
Each batch must state exact source IDs, dependencies, allowed files/operations, design decisions, schema/API/UI contracts, migration and rollback, tests and acceptance evidence. Unresolved OD blocks only affected scope. No inferred approval.
