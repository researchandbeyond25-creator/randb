# Project Baseline and Recovery

## Purpose and safety boundary

This document records the Stage 01 Batch 01.01 safety baseline for the local Research & Beyond development workspace. It does not authorize a production restore, schema migration, deployment, Git initialization, commit, or later batch.

## Sanitized environment baseline

- Project root: `D:\MoynullHasan\personal\RBOP_OPERATING_SYSTEM\research-and-beyond`
- Application: Next.js/React/TypeScript with PostgreSQL and local private uploads
- Authorized database observed: PostgreSQL 17.10 at loopback host `127.0.0.1`, port `55432`, database `research_and_beyond`
- Backup tools: PostgreSQL `pg_dump`/`pg_restore` 17.10
- Config mechanism: local `.env`; its values are not copied into source archives or this document
- Upload location resolved from configuration: repository-private `storage/uploads`
- Upload state at backup time: directory absent; zero existing upload files
- Git state: no `.git` directory; Git-native ignore/status verification is pending

## Private backup location and manifest

Backup artifacts are outside the repository and public paths:

`D:\MoynullHasan\personal\RBOP_OPERATING_SYSTEM\_private_backups\research-and-beyond\20261124_164541_batch_01_01`

Private manifest:

`D:\MoynullHasan\personal\RBOP_OPERATING_SYSTEM\_private_backups\research-and-beyond\20261124_164541_batch_01_01\BACKUP_MANIFEST.md`

The directory ACL grants access only to the current Windows user and `SYSTEM`. The ordinary source archive excludes `.env`, dependency/build output, logs and private runtime storage. Secret recovery remains the owner's separate secure responsibility.

## Verification results

- Source archive: `tar -tzf` PASS; 142 entries; secret `.env` absent.
- PostgreSQL archive: custom-format dump PASS for readability; `pg_restore --list` returned 67 catalogue lines.
- Upload backup: PASS for observed zero-state; upload directory did not exist.
- SHA-256 checksums: recorded and rechecked in the private manifest.
- Restore verification: NOT VERIFIED. A restore requires explicit authorization for a new isolated disposable database.
- Cross-artifact consistency: LIMITED. PostgreSQL created a transactionally consistent dump snapshot, but application writes were not quiesced; a guaranteed source/database/file point in time is not claimed.

## Source recovery procedure

1. Stop the application and preserve the damaged workspace for investigation.
2. Verify the archive hash against the private manifest.
3. Extract into a new empty recovery directory, never over the only working copy:

   ```powershell
   tar -xzf "<private-backup>\source_snapshot.tar.gz" -C "<new-empty-recovery-directory>"
   ```

4. Restore secrets from the owner's approved secret manager or secure offline record; do not take them from reports or source archives.
5. Install dependencies only under a separately authorized recovery/change process using the preserved lockfile.
6. Compare protected hashes and review before switching any working path.

## PostgreSQL recovery procedure

Never restore over the existing database. With separate approval, create a disposable local database and use placeholders so credentials are not exposed in command history:

```powershell
$env:PGPASSWORD = "<securely-supplied-password>"
& "<postgres-bin>\createdb.exe" -h 127.0.0.1 -p 55432 -U "<user>" "<new-isolated-database>"
& "<postgres-bin>\pg_restore.exe" -h 127.0.0.1 -p 55432 -U "<user>" -d "<new-isolated-database>" --no-owner --no-privileges "<private-backup>\postgres_research_and_beyond.dump"
Remove-Item Env:PGPASSWORD
```

Then validate schema, constraints, record counts, application read paths and access controls using an approved test plan. The current batch did not run these commands.

## Upload recovery procedure

The baseline contained no upload directory and no uploaded files. For a future non-empty backup:

1. Stop/quiesce writers.
2. Verify every manifest checksum and relative path.
3. Restore into a new private directory outside `public`.
4. Reject traversal, symlinks and unexpected files during review.
5. Reconcile file metadata with the corresponding database snapshot before cutover.
6. Switch the configured path only after explicit approval.

No upload restore is required for this zero-file baseline.

## Git safety preparation

`.gitignore` protects local environment secrets, credential/key files, private storage, dumps/backups, dependencies, build output, caches and logs while explicitly retaining `.env.example`. Because Git is not initialized, native `git check-ignore`, status and branch evidence are pending.

Recommended future sequence—requires separate owner approval and must not be executed from this batch:

1. Re-verify backups and repository hashes.
2. Review `.gitignore` and scan the prospective tracked set for secrets/private data.
3. Initialize local Git only.
4. Inspect the complete untracked set and verify ignored paths.
5. Stage only after owner review.
6. Create an initial baseline commit only with explicit commit authorization.
7. Configure a remote or push only under a separate explicit authorization.

## Pending approvals and limitations

- Local Git initialization and initial commit
- Any remote configuration or push
- Isolated PostgreSQL restore drill
- Automated restore verification and recurring backup retention policy
- Application quiescence procedure for coordinated database/file point-in-time backups
- Batch 01.02 and all deployment work

The backup proves archive readability and recorded checksum integrity, not production recoverability, disaster-recovery readiness, or full AC-04/AC-05 satisfaction.

## Batch 01.01-A follow-up — 24 November 2026

- Original source, PostgreSQL and upload-inventory checksums revalidated exactly.
- Source archive safety inspection found no absolute/traversal paths or links. It was extracted into an ACL-restricted disposable directory outside the repository: 108 files, zero hash mismatch against the original inventory, no real `.env`, and no private storage. The directory was removed after verification.
- A local Git repository was initialized at the project root on unborn branch `main`. Native checks confirm 0 tracked, 0 staged, 0 commits and 0 remotes. Representative secret, key, dependency, build, cache, storage, dump, backup and log paths are ignored. Approved source/config/docs remain eligible. Candidate secret-value scan found zero hits; `.env.example` is the one expected sensitive-name candidate and contains placeholders.
- The local PostgreSQL 17.10 server and existing application database were reverified. Existing database OID remained `16385`; normalized pre/post logical content SHA-256 matched: `5A3BD6BF0BA72BE38D15D53BC8669F756176B0AD5B95DBDEC7669574A5C63A19`.
- Actual restore drill is **BLOCKED**. The existing application role has neither `CREATEDB` nor superuser privilege, and `createdb` returned `permission denied to create database`. No disposable database was created, restored or dropped; prefix audit found zero `rb_restore_drill_%` databases. Roles and server configuration were not changed.
- Remaining gate: an owner-provided authorized local role with permission to create and remove exactly one disposable database, or owner/DBA creation of the uniquely named empty database with delegated ownership. Do not grant privileges or reuse an existing database implicitly.
- Initial staging/commit, remote configuration, recurring/off-device backup policy and the isolated restore drill remain pending explicit follow-up authorization. Local extraction verification is not a complete application recovery test.
