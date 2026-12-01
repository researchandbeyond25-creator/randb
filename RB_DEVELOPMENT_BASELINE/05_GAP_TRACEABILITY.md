# Canonical gap register — verbatim rows from v3 audit
Audit observations are historical, not newly verified.

| Gap / title | Owner; secondary | Requirements / baseline ref | Observation; evidence | IMP; security | Priority; release | ACT; dependencies | AC; confidence |
|---|---|---|---|---|---|---|---|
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

## Primary stage ownership
- Stage 01: GAP-0034, GAP-0035, GAP-0036, GAP-0039
- Stage 02: GAP-0001, GAP-0003, GAP-0033
- Stage 03: GAP-0007, GAP-0008, GAP-0025, GAP-0028, GAP-0029
- Stage 04: GAP-0004, GAP-0005, GAP-0006, GAP-0037
- Stage 05: GAP-0013, GAP-0014, GAP-0038
- Stage 06: GAP-0002, GAP-0015
- Stage 07: GAP-0009, GAP-0010, GAP-0011, GAP-0012
- Stage 08: GAP-0016, GAP-0017, GAP-0018, GAP-0019, GAP-0020, GAP-0023, GAP-0026
- Stage 09: GAP-0021, GAP-0022
- Stage 10: GAP-0024, GAP-0027
- Stage 11: GAP-0030, GAP-0031, GAP-0032
- Stage 12: GAP-0040
Minimum R1 reporting, client access and QA must precede advanced stages. No gap closed by planning.
