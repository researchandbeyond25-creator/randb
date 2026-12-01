# Research & Beyond emergency launch 04

The R2 storage integration is implemented, tested and building. The cloud connections could not be completed: Aiven and Cloudflare credentials were never supplied to this session, and a non-interactive session cannot run a hidden credential prompt. Everything that did not need a credential is finished, and two blocking problems were found and are described below.

**Read section H first.** The GitHub repository is currently **public**.

## A. Local and cloud Super Admin provisioning

- **Not done, in either environment.** The intended account is `Research & Beyond Admin` / `researchandbeyond.25@gmail.com`, but §5 requires the rotated password to come from the owner through secure input, and no password was available.
- The mechanism is ready and was verified in Prompt 03. `scripts/create-admin.mjs --prompt` reads the name, email and password from a hidden terminal prompt with confirmation, uses the existing scrypt hashing, upserts on email so no duplicate is created, and preserves unrelated accounts. Because signed sessions are bound to the password hash, changing the password invalidates that account's existing cookies automatically.
- The existing local `admin@localhost.test` account still works: real browser login plus authenticated reads of all six CMS pages passed again after this session's changes (16 of 17 checks; the one failure is the synthetic inquiry deliberately deleted at the end of Prompt 03, so there was nothing left to find).
- No new role, RBAC, identity table or authentication architecture was introduced.

Exact action: in a terminal in the project folder, run `node --env-file=.env scripts/create-admin.mjs --prompt`, then the same command with `--env-file=.env.cloud-admin` once the cloud database exists.

## B. Aiven database migration and verification

- **Not migrated.** No administrative credentials or CA certificate were supplied, so nothing was connected to, created, imported or overwritten. The cloud service was never authenticated to.
- What *was* verified for real, without credentials:
  - DNS resolves `research-and-beyond-db-research-and-beyond.d.aivencloud.com` to `139.59.107.0`.
  - Outbound TCP to port `19710` from this machine is **open**.
  - A real TLS handshake succeeds, and the presented certificate chain was captured and checked.
- `scripts/aiven.mjs` performs the whole §6 sequence in four explicit commands — `inspect` (read-only: version, privileges, existing databases, target contents), `provision` (create `research_and_beyond` and the restricted `rb_app` role, then grant), `migrate` (dump local, restore, re-grant, verify) and `verify`.
- Migration safety is built in, not left to care: the restore runs `pg_restore --exit-on-error --single-transaction --no-owner --no-privileges`, so local roles and ownership are not carried over and a partial restore cannot be left behind. It **refuses to restore over a populated target** unless `--approve-nonempty` is passed. It removes synthetic test records from the target after restore, and it aborts if `publish_testimonials` or `publish_stats` arrived set to `yes`. It never drops or resets the local database.
- Verification after restore covers the server version, per-table record counts, constraint, index and sequence totals, each sequence's `last_value`, the six approved business settings, admin hash integrity and the runtime role's actual privileges on `inquiries`.
- Local client tools are PostgreSQL 18.6 against the 18.7 target, which is compatible.

## C. Database permissions and verified TLS

- The Prompt 03 TLS implementation is preserved intact and is now proven to be sufficient for Aiven. Nothing was weakened; `rejectUnauthorized` stays `true`, hostname verification stays on, connection-string TLS parameters are still stripped so they cannot override it, the administrative scripts share the same configuration, the pool maximum is still 5, and clients are still released in a `finally` block.
- **This was worth checking rather than assuming.** The server certificate's common name is `research-and-beyond-db-1`, which does *not* match the host being connected to. Had that been the whole story, strict hostname verification would have failed and the tempting "fix" would have been to disable it. It is not the whole story: the certificate's SAN list does include `research-and-beyond-db-research-and-beyond.d.aivencloud.com`. Both checks were run directly against the captured certificate and both pass:
  - chain validation against the project CA — `OK`
  - `-verify_hostname research-and-beyond-db-research-and-beyond.d.aivencloud.com` — `OK`
- The chain root is a self-signed per-project CA, so the Aiven CA certificate is **required**; without it a verifying connection cannot succeed. Supply it with `DATABASE_CA_CERT_FILE`, which trusts it for the database connection only, rather than `NODE_EXTRA_CA_CERTS`, which trusts it process-wide.
- The CA presented by the server was saved for comparison only, with its SHA-256 fingerprint and an instruction to match it against the Aiven console download before use. A CA taken off the wire should not be trusted on its own.
- Runtime grants are limited to what the application actually uses: `CONNECT`, `USAGE` on the schema, `SELECT/INSERT/UPDATE/DELETE` on tables, `USAGE/SELECT` on sequences, matching default privileges for future tables, and an explicit `REVOKE CREATE` so the runtime role cannot create objects. Administrative credentials are used only by `scripts/aiven.mjs`.

## D. R2 implementation and actual object-operation results

- **Implemented and type-checked; not yet exercised against the real bucket,** because no Cloudflare credentials were supplied. No success is being claimed on the strength of mocked tests.
- One dependency was added: `@aws-sdk/client-s3@3.1183.0`, pinned exactly. Nothing else was upgraded. It introduced **no** new advisories — the production-only audit still reports just the pre-existing Zod one. The three critical advisories `npm install` mentions are all in the Vitest dev chain and do not ship.
- `src/lib/storage.ts` is server-only and imports the SDK lazily, so it never enters a client bundle and a local-storage deployment does not load it. It provides upload, retrieve as a stream, retrieve as a buffer, existence check, delete, batch delete, and object metadata with content type.
- Configuration is validated before any operation and reports *every* problem at once. The §8 endpoint rule is enforced as a real check: an endpoint carrying a path is rejected with a message naming the segment to remove, because the SDK appends the bucket itself and the objects would otherwise land under `<bucket>/<bucket>/…`.
- Object keys are generated, never client-controlled: `<folder>/<16 random bytes>/…` with a sanitized readable tail. `isSafeObjectKey()` re-checks the shape before every call, so a tampered database row cannot reach an arbitrary object. **A test caught a real bug here**: a filename such as `report..pdf` produced a key that the validator then rejected, which would have failed that upload. Dot runs are now collapsed, and the generator is asserted to always produce a key its own validator accepts.
- Failure handling meets §9: a partial multi-file upload deletes the objects already written, and a database transaction that fails after storage removes exactly the keys that were saved. Nothing is listed and no prefix is swept, so unrelated objects cannot be deleted. Cleanup that itself fails is logged explicitly rather than swallowed.
- `scripts/verify-r2.mjs` performs the real §11 sequence — connect, upload, confirm existence, retrieve, compare SHA-256, check content type and metadata, confirm unauthorized access is refused (both an anonymous HTTP fetch and a wrong-secret client), delete only that object, confirm it is gone. It works inside a unique `_synthetic-verification/<run id>` prefix and cleans up even on failure.

Exact action: fill in the R2 values in `.env.cloud-test`, then run `npm run cloud:verify-r2`.

## E. Storage architecture and existing file compatibility

- **No schema change was needed.** PostgreSQL keeps the metadata and R2 keeps the objects; the existing `inquiry_files.stored_name` column holds the object key, which has the same shape as the relative path it held before. No migration, no new column, no changed file reference.
- The private download endpoint now tries R2 first when R2 is configured and **falls back to local disk**, so any attachment stored before the move keeps downloading. It still requires a signed-in admin, still serves `application/octet-stream` with `nosniff` and `private, no-store`, and never echoes a stored content type back as the response type.
- There are currently no historical files to migrate: `inquiry_files` has 0 rows and no `storage/` directory exists. Nothing was deleted or re-pointed.
- The bucket stays private. No public development URL, public access, CORS rule, anonymous download or listing was enabled. `PUBLIC_UPLOADS_ENABLED` remains `false`, and R2 does not change the fact that malicious-upload inspection and quarantine are still unresolved — customer attachments must stay off until separately authorized.

## F. Local application running with cloud infrastructure, and actual verification

- **Not achieved.** The application cannot be pointed at Aiven or R2 without credentials, so the §13 cloud-backed checks, the synthetic cloud inquiry and the cloud settings update were not performed.
- The scaffolding is complete and the dangerous part is handled. `.env.cloud-test` (git-ignored) binds to loopback on port 3100, uses a separate session secret, keeps uploads disabled and selects R2.
- **§12's warning about mixing credentials is a genuine hazard, and it is now caught automatically.** Next.js also loads `.env` and fills in only keys that are *not* already set. Values from `--env-file` therefore win — but any key missing from the cloud file is silently supplied by the local `.env`, which would leave the app talking to localhost PostgreSQL while appearing to run against Aiven. This was confirmed by reading `@next/env`, not assumed. `scripts/cloud-preflight.mjs` fails loudly on exactly that: it rejects a loopback database host, a missing CA, `DATABASE_SSL` not `true`, incomplete R2 settings, uploads enabled, a weak session secret, and any `NEXT_PUBLIC_` variable with a credential-like name. It then really connects over verified TLS and prints the server version, user, database and record counts. Run against the local `.env` it correctly refused, naming the localhost fallback.
- Current local state: a regression server was run on `http://127.0.0.1:3101` against the **local** database after all changes. Both homepages, the policy routes, robots and sitemap returned 200; `/admin` and `/admin/settings` returned 307 to the login page; the private file endpoint returned 401; and the approved business values still render. Admin login and all six authenticated CMS pages passed. So this session introduced no regression.
- A stale server from the previous session still holds port 3100 serving an older build. Stopping processes is not permitted from this session, so please close that terminal before running `npm run start:cloud`.

Exact action: fill in `.env.cloud-test`, then `npm run cloud:preflight` → `npm run cloud:verify-r2` → `npm run start:cloud`.

## G. Environment variable names and private configuration locations

- `.env.example` is updated with every supported name and safe placeholders only — no real secret. It now documents `STORAGE_PROVIDER`, the six `R2_*` variables, `DATABASE_CA_CERT` / `DATABASE_CA_CERT_FILE` / `NODE_EXTRA_CA_CERTS`, and why a TLS parameter inside `DATABASE_URL` is ignored.
- Private, git-ignored, local only:
  - `.env.cloud-test` — local app against cloud services (placeholders to fill in).
  - `.env.cloud-admin` — Aiven administrative credentials for `scripts/aiven.mjs`; delete it once migration is done.
- Outside the repository, in `%LOCALAPPDATA%/ResearchAndBeyond-v2/launch03-production-config`:
  - `env.production.template` — all 24 Hostinger variables, including a production `SESSION_SECRET` generated in Prompt 03 and kept separate from local secrets.
  - `aiven-ca.observed-from-handshake.pem` and `AIVEN-CA-NOTE.txt` — for fingerprint comparison against the console download.
  - `recovery-tools/` — the verified backup and restore-verification scripts.
- `TRUSTED_CLIENT_IP_HEADER` is deliberately left empty everywhere until the Hostinger ingress is verified.

## H. GitHub readiness and authorization status

**The repository is public. Nothing was staged, committed, remote-configured or pushed.**

`https://api.github.com/repos/researchandbeyond25-creator/randb` answers an unauthenticated request with HTTP 200 and reports `"private": false, "visibility": "public"`. It is empty (size 0, no commits). §3 requires the repository to be private before any authorized push, so a push now would publish the entire source tree to anyone.

Exact action, before anything is pushed: open the repository's Settings → General → Danger Zone → **Change repository visibility → Make private**, then confirm.

Everything else is ready. Git authentication is available through the `manager` credential helper, so the GitHub CLI is not needed. A secret scan across all 145 files git would actually track found no credentials; its only four hits are synthetic fixtures in a test file (`u:p@db.example.net`, a dummy certificate body). `.gitignore` excludes real environment files, the new `.env.cloud-*` files, database credentials, R2 and SMTP credentials, certificates and keys, backups, private attachments, build artifacts and local agent state — each confirmed with `git check-ignore`.

Still your decision: about 247 KB of superseded internal analysis documents (`RB_PROJECT_COMPREHENSIVE_AUDIT_REPORT.md` and the three `RB_PHASE_04_COMPREHENSIVE_GAP_ANALYSIS_REPORT*.md` versions) would be committed as they stand. Excluding them from the repository while keeping them on disk is recommended, but they were left untouched rather than dropped without your say.

Staging, the first commit, the remote and the push all remain unauthorized and were not attempted. No Hostinger deployment was triggered.

## I. Test and build results

All on Node.js 22.23.4.

| Check | Result |
| --- | --- |
| Application typecheck | PASS |
| Test typecheck | PASS |
| Automated tests | PASS — 28 of 28 across 7 files (21 before, plus 7 new storage tests) |
| Production build | PASS — exit 0, with the three pre-existing upload filesystem-tracing warnings |
| Local regression (local database) | PASS — public routes, admin boundaries, business values, admin login, six CMS pages |
| Production-only `npm audit` | Unchanged: one pre-existing Zod advisory; the new SDK added none |

Mocked versus real, stated plainly. **Real:** Aiven DNS, TCP 19710, the TLS handshake, certificate chain and hostname verification, local database reads and writes, admin login and CMS access, the production build. **Not mocked but not yet run:** the R2 object operations and the Aiven migration, both of which need credentials. **Mocked only:** the inquiry-route unit tests and the storage configuration tests, which deliberately make no network calls, keeping the automated suite isolated from production resources as §17 requires.

## J. Remaining Hostinger, SMTP and legal blockers

1. **GitHub visibility — public.** Make it private before any push. Highest priority, because the mistake is not reversible once the code is out.
2. **Credentials.** Rotate the Aiven administrative password and the admin password first — both were shared in an earlier conversation and must be treated as exposed. Then supply, by filling in the ignored env files rather than sending them here: the rotated Aiven admin URI, the Aiven CA, the new Super Admin password, the Cloudflare account ID, the R2 access key ID and secret, and the R2 S3 endpoint.
3. **Isolated cloud test database.** §12 asks for functional write testing against an isolated database rather than production. On the Free plan an extra database may not be permitted; `scripts/aiven.mjs inspect` will report whether it is, and if not the safe alternative needs your approval.
4. **SMTP — still an advertising blocker.** Unchanged from Prompt 03 and still the most commercially important gap. In production `sendMail` throws when `SMTP_HOST` is empty and the inquiry route catches it, so a lead is **saved but nobody is notified**. Do not spend on ads until this is configured and a real delivery test passes to an approved recipient.
5. **Trusted ingress.** `TRUSTED_CLIENT_IP_HEADER` stays empty until the Hostinger ingress is verified to overwrite the header and direct access to Node is ruled out. While empty, every visitor shares one bucket of 5 inquiries per 10 minutes, which would reject genuine leads under ad traffic. The real outbound egress IP for Aiven's allowlist must also be read from inside Hostinger, not guessed.
6. **Legal.** Still awaiting the retention period, the payment and cancellation wording, and approval to remove the draft labels. The bilingual drafts remain marked as drafts and `noindex`; no label was removed.
7. **Build memory.** The build used three parallel workers here. On one core with 2 GB it may run out of memory; the fix is fewer workers or building elsewhere, not changing the application.

## K. Changed files and rollback procedure

- New — `src/lib/storage.ts`, `scripts/verify-r2.mjs`, `scripts/aiven.mjs`, `scripts/cloud-preflight.mjs`, `tests/unit/storage-config.test.ts`, `.env.cloud-test` and `.env.cloud-admin` (both git-ignored), and this report.
- Changed — `src/lib/uploads.ts` (provider-aware save plus compensating cleanup), `src/app/api/admin/files/[id]/route.ts` (R2 with local fallback), `src/app/api/inquiries/route.ts` (cleanup call), `package.json` and `package-lock.json` (one added dependency, three cloud scripts), `.env.example`.
- Rollback: no database was migrated and no cloud resource was created, so there is nothing to undo in the cloud. To undo the code, delete the new files, restore the four changed source files from the Prompt 01 baseline at `%LOCALAPPDATA%/ResearchAndBeyond-v2/launch01-baseline-20261130-215708`, and run `npm install` after removing `@aws-sdk/client-s3` from `package.json`. Setting `STORAGE_PROVIDER` to anything other than `r2` returns the application to local-disk storage with no code change at all.
- Database rollback still uses the Prompt 03 dumps with recorded checksums: `launch03-db-backup-20261201-194120` (before any write) and `launch03-db-backup-20261201-200759` (after configuration), both proven restorable into a throwaway database.
- No existing database was deleted or reset, no cloud record was touched, no credential was exposed, TLS verification was never disabled, the bucket was never made public, customer uploads remain disabled, no service was purchased, and no deployment was triggered. SG-RESTORE-01 remains open and mandatory before roadmap Batch 01.05.

## Final status

**BLOCKED**

The R2 integration is written, tested and building, and the Aiven TLS design is proven to work against the real server. What stands in the way is not engineering: the GitHub repository is public and must be made private, and the Aiven and Cloudflare credentials have not reached this session. Both are short owner actions, and the three `npm run cloud:*` commands will complete the verification once they are done.
