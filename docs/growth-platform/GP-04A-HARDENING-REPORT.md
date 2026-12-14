# GP-04A — Hardening, recovery verification and corrections

**Assignment:** GP-04A, resumed and completed as GP-04A-R
**Date completed:** 12 December 2026
**Scope:** six fixes against the GP-04 CMS, plus the verification GP-04 deferred
**Environment:** local development only — `127.0.0.1:5432/research_and_beyond`, local disk
storage. No production database, no R2 bucket, no deployment, no Git commit.

---

## 0. Why this report exists in two parts

GP-04A was interrupted on 12 December 2026 at about 04:25 local time, part-way through
FIX-02. The work on disk at that point was substantial and correct, but nothing recorded
what had been done, which of the six fixes were finished, or what had been verified. The
first task of GP-04A-R was therefore to establish that from the code and the database
rather than from memory.

What follows separates **what the interrupted session had already achieved** from **what
GP-04A-R added**, because the difference matters for review: the first is work being
accepted, the second is work being proposed.

---

## 1. Outcome by fix

| Fix | Subject | Status | Done by |
|---|---|---|---|
| FIX-01 | Backup and restore verification | **Complete and verified** | Tooling: interrupted session. Final-state verification: GP-04A-R |
| FIX-02 | Image optimisation and privacy | **Complete and verified** | Pipeline: interrupted session. Dependency, migration, one defect, tests: GP-04A-R |
| FIX-03 | Development delete dialog | **Not reproducible; verified working** | Corrected by the interrupted session; proved on both builds by GP-04A-R |
| FIX-04 | Process section CMS control | **Complete and verified** | Implementation: interrupted session. Verification: GP-04A-R |
| FIX-05 | Page Builder source semantics | **Complete and verified** | Implementation: interrupted session. Regression tests: GP-04A-R |
| FIX-06 | FAQ record reconciliation | **Closed** — reconciled by GP-04A-R, residue deleted under owner authorisation 12 Dec 2026 | GP-04A-R, closed in GP-05 |

---

## 2. Source checkpoint

Before anything was changed, the whole uncommitted working tree was captured outside the
repository, and the capture was proved to reconstruct it.

```
C:\Users\hi\AppData\Local\ResearchAndBeyond-v2\GP-04A-R-CHECKPOINT-20261212-213535
```

| Item | Value |
|---|---|
| Base commit | `6cca45f` (identical to `origin/main`) |
| Tracked changes | `tracked.patch`, 296,028 bytes, `git diff HEAD --binary` — includes the 3 deletions |
| Untracked source preserved | 151 files, 1,061,006 bytes |
| Untracked paths deliberately excluded | 434 |
| Verification | 193 files compared byte-for-byte against the live tree: **0 content differences**; all 3 deletions reproduced |

The verification was done by cloning the repository at `6cca45f` into a scratch
directory, applying the patch, copying the preserved files over it, and hashing every
file. The 39 files that differed by SHA-256 differed only in line endings, introduced by
`git checkout` on Windows; after normalising CRLF to LF, nothing differed at all.

Excluded by design, and why: `.env` and every variant, `ca.pem` (credentials);
`storage/` (customer inquiry attachments); `_private_backups/` and `*.dump` (database
dumps); `docs/growth-platform/evidence/` (screenshots, large and regenerable);
`node_modules/`, `.next/`, `test-results/` (install and build output).

Restoring from it is documented in `README.txt` inside the checkpoint. No `git reset`,
`git clean`, `git checkout` or `git stash` was used at any point in GP-04A-R.

---

## 3. FIX-01 — Backup and restore verification

### What existed already

`scripts/db-backup.mjs` and `scripts/db-verify-restore.mjs`, both wired into
`package.json`. The restore verifier creates a **whole throwaway PostgreSQL cluster**
with `initdb`, binds it to a free loopback port with trust authentication, restores the
dump into it, inspects it, then stops and deletes it. The application role is never
granted `CREATEDB` or `SUPERUSER`, and the source database is never contacted — the
script reads a dump file and takes no `DATABASE_URL` connection at all.

A run on 12 December at 04:15 had verified a dump taken at 02:14. That dump predated
migration 0002, so it proved less than it appeared to.

### What GP-04A-R added

1. The expected table count was raised from 27 to 28 (`process_steps`, from migration
   0002). It is still an explicit constant rather than a figure derived from the dump:
   the check exists to notice a restore that produces a different schema from the one
   the release expects, and a self-derived number could not notice anything.
2. Two checks were added, because migration 0003 adds a **column** and migration 0002
   adds rows, and neither is visible in a table count:
   - `media_assets.derivatives` exists as `jsonb` and its array-only constraint is
     present — a restore that lost either would produce a database the Media Library
     cannot write to, which is worth catching here rather than on the owner's first
     upload after a recovery;
   - every `process_steps` row came back, each with its published snapshot.

### Final-state evidence

Target confirmed local before anything ran: `127.0.0.1:5432/research_and_beyond`,
`DATABASE_SSL=false`, credentials present and never printed.

```
Backup : research_and_beyond-2026-12-12T16-17-05-697Z.dump (111.6 KiB)
Source : not contacted — the verifier reads the dump only
```

| Check | Result |
|---|---|
| Throwaway cluster | created (trust auth, loopback only, no credential), started on 127.0.0.1:61444 |
| `pg_restore` | completed with no error and no notices |
| Tables | 28 |
| Views | `media_usage`, `published_media` — both queryable |
| Constraints | 28 primary key, 34 foreign key, 10 unique, 28 check |
| Indexes | 54 |
| Sequences | 21, every one at or past its table's maximum id |
| Media rendition column | `media_assets.derivatives` jsonb, array-only constraint present |
| Process steps | 4 rows, all published |
| Published snapshots | 4 of 4 active services; a representative snapshot read back and matched its live row |
| Representative content | 8 FAQs, 4 testimonials, 2 inquiries |
| Migration history | `0001:cms-foundation@327b7d96dbe598b8`, `0002:process-steps@ca03f8fd310f688a`, `0003:media-derivatives@c757c181c736b000` |
| Repeat-run safety | no pending work, no checksum drift |
| Teardown | cluster stopped, disposable cluster removed; no leftovers in `%TEMP%` |

Row counts restored: `admins=1 announcements=0 capabilities=0 case_studies=0
cta_definitions=0 faqs=8 final_cta=1 footer_config=1 hero_content=1 homepage_sections=1
industries=0 inquiries=2 inquiry_files=1 media_assets=0 nav_items=0 page_publications=0
process_steps=4 products=0 projects=0 schema_migrations=3 service_categories=0
services=4 settings=0 team_members=0 technologies=0 technology_groups=0 testimonials=4
why_us_points=0`.

**Production restoration remains a separate release gate.** Nothing here touched or
contacted a production database, and no claim is made about one.

---

## 4. FIX-02 — Image optimisation and privacy

### What existed already

A complete pipeline in `src/lib/cms/image-pipeline.ts`, used from both Media Library
entry points via `prepareForStorage` in `src/lib/cms/media.ts`, with `?w=` rendition
delivery in `src/app/api/media/[id]/route.ts` and `srcset` emission through
`toMediaRef` and `MediaFrame`. Migration `0003-media-derivatives.sql` was written but
**not applied**.

It also already contained the correction that matters most. Replacing the bytes behind a
published media id used to change the public site the instant the file was uploaded — no
publish, no preview, no way back — because a record's snapshot stores the media *id* and
`published_media` grants access by id. That is a publication-isolation defect, and
`replaceMediaFile` now refuses an in-use published asset and tells the owner the route
that does respect the lifecycle. GP-04A-R confirmed the refusal end to end rather than
re-deriving it.

### 4.1 The dependency, corrected

`sharp` was undeclared. The pipeline imported it directly while relying on
`next@16.4.6` carrying it — and Next lists it under `optionalDependencies`, so an
install run with `--omit=optional`, or a Next upgrade that drops it, would leave the
import unresolvable at runtime with nothing in `package.json` to explain why.

| | Before | After |
|---|---|---|
| `package.json` | absent | `"sharp": "0.35.5"` in `dependencies`, exactly pinned |
| Resolution | transitively, as an optional dependency of Next | directly, non-optional |
| Version | whatever Next resolved | the same 0.35.5, so the install tree is unchanged |

Reviewed for the deployment target:

- **Engines.** `sharp@0.35.5` requires Node `>=20.9.0`. Hostinger runs Node 22. ✔
- **Native binaries.** A clean production install was dry-run for the target platform:
  `npm ci --dry-run --omit=dev --os=linux --cpu=x64 --libc=glibc` resolves 71 packages
  including `sharp 0.35.5`, `@img/sharp-linux-x64 0.35.5` and
  `@img/sharp-libvips-linux-x64 1.3.4`. Both are **prebuilt**, so the server needs no
  compiler, no `node-gyp` and no system libvips. ✔
- **Lockfile.** `package-lock.json` records all 28 `sharp`/`@img` packages across every
  platform, so a Linux install resolves without re-resolving the tree. ✔
- **Runtime.** Verified in process: sharp 0.35.5 on libvips 8.18.7, with WebP input and
  output, AVIF input and GIF input all present. ✔
- **Security.** `npm audit --omit=dev` reports **one** production vulnerability and it is
  not sharp: `zod <4.6.6` (high, memory exhaustion while validating oversized
  constrained collections, GHSA-mrhx-c7xc-m3w5). It is pre-existing, the fix is a major
  version bump, and it is **out of GP-04A-R scope** — raised as a release gate in §10.
  Adding sharp introduced no advisory.

The stale comment in `image-pipeline.ts` that argued sharp "is not a new dependency" was
replaced with the corrected reasoning, so the file no longer explains a decision that
has been reversed.

### 4.2 The migration, applied

| Step | Evidence |
|---|---|
| Target confirmed local | `127.0.0.1:5432/research_and_beyond` |
| Pre-migration backup | `research_and_beyond-2026-12-12T15-39-58-594Z.dump` (111.2 KiB) |
| Applied | `0003 media-derivatives` at 2026-12-12 15:40:09 |
| Repeat-run safety | run twice more: "No pending migrations", no checksum drift |

Additive, confirmed by reading the database rather than the migration file:

- `media_assets.derivatives` — `jsonb`, `NOT NULL`, `DEFAULT '[]'::jsonb`;
- constraint `media_assets_derivatives_is_array` — `CHECK (jsonb_typeof(derivatives) = 'array')`;
- every pre-existing row valid under the new column with no backfill;
- `media_usage` and `published_media` unchanged and still queryable — no view depends on
  `media_assets.*`, so adding a column cannot change what they return.

No backfill is attempted, and that is deliberate: re-encoding an owner's existing files
is a content change, and content changes are the owner's to make.

### 4.3 One defect found and corrected

The header probe passed `limitInputPixels: pixelCap` to `sharp(...).metadata()` as "belt
and braces". libvips throws on an oversized input **at metadata time**, so:

- the explicit dimension check below it was unreachable, and an owner who exported a
  12000 px photo was told the file "could not be read. It may be corrupt or only partly
  uploaded" — wrong, and it sends them to re-export a file that was never damaged;
- the same throw swallowed the per-frame accounting for animations, so the limit's
  frame-aware message could never appear.

The protection itself always held: the image was refused either way. What was broken was
the diagnosis. The probe is now uncapped — reading a header is not a decode, so there is
nothing to protect against at that step — while **every pass that actually decodes still
carries `limitInputPixels`**, so a header that understates its own size is still stopped
before it can allocate anything. Two tests now pin the accurate messages.

### 4.4 Verified pipeline properties

Each row is asserted by a test named in §8.

| Property | How it is verified |
|---|---|
| Real decoding and validation | a full decode happens; corrupt and truncated files are refused |
| Pixel limit, oversized protection | header dimensions refused before any decode, with the real size in the message; `limitInputPixels` on every decode as a second line |
| Per-frame accounting | a 12-frame animation is measured across its frames, and says so |
| EXIF, GPS, device, author removal | asserted in the parsed metadata **and** in the raw bytes, for the primary and for every rendition |
| Correct orientation | a landscape JPEG tagged orientation 6 is stored portrait, and the tag is gone so nothing rotates it twice |
| Aspect ratio preserved | 3000×1500 → 2400×1200; every rendition keeps the source ratio |
| No upscaling | a 240×160 image keeps its own size and gets no renditions |
| Optimised output | WebP for every input, quality chosen by what the source was |
| Transparency preserved | alpha survives into WebP; 4 channels, no flattening onto a background |
| Animation | an animated GIF stays animated with all frames; a still is not animated; animations get no renditions, by design |
| Accurate dimensions and sizes | reported values re-read from the stored bytes; filmstrip height divided back to one frame |
| Responsive `srcset` | only widths narrower than the stored image; narrowest first; delivered at `?w=` |
| Safe replacement and cleanup | renditions removed on failure; old object and its renditions removed only after the row points at the new ones |
| No unprocessed original retained | the upload bytes are discarded; only processed bytes are written |

End to end, through the owner's own screens, on both builds: a 2000×1250 JPEG carrying
EXIF, GPS (IFD3), device and author was uploaded and came back as WebP with none of those
strings in the delivered bytes; `?w=480` served a genuinely smaller 480 px rendition with
its own ETag; a crafted `?w=` value never reached another object; every width of an
unused asset 404s to a visitor; publishing the record made it public and the page emitted
`srcset` with `?w=480 480w` plus `sizes`; replacing the live file was refused and the
public bytes did not change; after taking the record off the website the replacement
succeeded, was WebP, was stripped, and had fresh renditions; an SVG was refused with a
reason.

### 4.5 Preserved, as required

PDF handling is untouched and still passes through unprocessed — there is no safe
re-encoding of a document in this codebase, and rewriting one risks breaking a file the
owner needs exactly as issued. Approved external video references (YouTube, Vimeo, https
only, nothing fetched server-side) are untouched. Confidential inquiry attachments never
reach this module: they travel a separate path with its own prefix, and
`image-pipeline.ts` is not imported into it. Storage was local disk throughout.

---

## 5. FIX-03 — Development delete confirmation dialog

**The reported defect does not reproduce.** The type-to-confirm dialog opens on the
first click on the development server, in 204 ms, with no console error and no page
error.

The interrupted session had already corrected it. The fix is visible in
`src/components/admin/kit/Dialog.tsx`: `ConfirmDialog` returns `null` when closed, so
the dialog body is unmounted rather than reset in an effect. Its own comment records
why — "React 19 rejects setState in an effect outright" — which is consistent with a
dev-only failure, because that rejection surfaces in development and would take the
client component's hydration with it while a production build behaved differently. The
pre-fix code no longer exists on disk (the dialog is new, uncommitted work, and the
committed baseline at `6cca45f` still uses `window.confirm`), so the root cause is
attributed from that evidence rather than demonstrated by reproducing it.

What GP-04A-R added is a regression guard. The shared `confirmDestructive` test helper
clicks up to six times before giving up, which is right for specs whose subject is
something else, but it means **no existing test could fail if the dialog stopped
responding to the first click**. `tests/e2e/gp04a-delete-dialog.spec.ts` clicks exactly
once.

Verified on both builds, 7 tests each, all passing:

| | development (`:3000`) | production (`:3200`) |
|---|---|---|
| Opens on the first click | ✔ | ✔ |
| Confirm disabled until the word matches exactly (wrong case and prefixes refused) | ✔ | ✔ |
| Escape cancels and focus returns to the trigger | ✔ | ✔ |
| Focus trapped: 8 tabs forward, 8 back, never leaves the dialog | ✔ | ✔ |
| Cancel closes it and the record survives | ✔ | ✔ |
| Confirmed deletion removes the record, and its page 404s | ✔ | ✔ |

No confirmation requirement was weakened. Every record used was a disposable draft
created and deleted by the spec.

---

## 6. FIX-04 — Process section CMS control

Not rebuilt. Verified, and the original wording checked against the committed source it
came from.

**Wording preserved exactly.** All four steps match the pre-migration dictionary
byte-for-byte, in both languages, titles and body text, compared against
`git show 6cca45f:src/lib/i18n.ts`:

| # | English | Bangla |
|---|---|---|
| 1 | Send your requirement | রিকোয়ারমেন্ট পাঠান |
| 2 | Discussion and quotation | আলোচনা ও কোটেশন |
| 3 | Start the work | কাজ শুরু |
| 4 | Delivery and revisions | ডেলিভারি ও সংশোধন |

Each is a `process_steps` row with `status = published` and an intact
`published_snapshot`.

| Requirement | Result |
|---|---|
| Bangla and English step titles | ✔ rendered in order on `/` and `/en`, read from the DOM of `#process` |
| Bangla and English descriptions | ✔ |
| Step ordering | ✔ a step at `sort_order 99` renders after the four originals |
| Enable and disable | ✔ individually by publish/unpublish; the whole section by its toggle |
| Add and remove | ✔ a fifth step added as a draft and deleted again |
| Draft preview | ✔ visible at `/preview/en` and `/preview/bn` before publishing |
| Publication isolation | ✔ a draft is on neither public page; an edit to a published step stays private until published again; a visitor requesting `/preview/en` is redirected to the login screen and receives no draft |
| Responsive layout adaptation | ✔ four steps share one `lg:grid-cols-4` rail; five wrap to `lg:grid-cols-3` and the single-row rail is dropped; numbering follows position, 01–05 with no gap |

11 tests, passing on both builds. The owner's four steps were never edited or deleted;
everything destructive happened to a fifth step the spec created and removed. One
property worth recording because it was initially misread as a bug: switching the
section off is a **draft** change, and the live page keeps the published layout until
the homepage itself is published. The spec asserts that isolation and deliberately never
publishes the homepage.

---

## 7. FIX-05 — Page Builder content source semantics

Already corrected by the interrupted session, in `src/lib/content/section-data.ts`, and
wired into the admin editor — `diagnoseSection` is called from
`src/app/admin/(panel)/pages/home/[key]/page.tsx` and rendered by its `SourceWarning`.
What GP-04A-R added is 23 regression tests, because nothing pinned the behaviour.

| Rule | Behaviour, asserted |
|---|---|
| All Published | every eligible published record |
| Featured Only | featured records only; **nothing** when nothing is featured |
| Manual Selection | exactly the listed ids, in the owner's order; unresolvable ids dropped and named; nothing when all are deleted or none are listed |
| Category Filter | exact match only — not case-insensitive, not partial; nothing for an unknown or blank category, and the categories that do exist are reported |

When nothing is selected: the public section is **hidden** (`resolveSections` drops it),
and the admin editor shows a content-availability warning that names the reason —
missing ids, unknown category, nothing listed, or no published records at all.

`empty_fallback` is the only widening path. It defaults to `false`, is parsed strictly
(`o.empty_fallback === true`), and the admin control says what leaving it off means. With
it on, the widening is reported as having happened rather than hidden.

Two further properties are pinned because they are the ways this could silently come
back: `limit` and `sort` apply **after** the rule and never top the list back up (two
featured records with a limit of three yields two), and the admin reading and the page
rendering are checked to agree for every rule — the same function serves both, so a
warning an owner reads can never describe records a visitor will not see. `applySectionData`
leaves its inputs untouched, so a preview and the live page resolve independently.

---

## 8. Tests added

All run from the repository's existing harnesses. 76 new assertions across 5 files.

| File | Tests | Subject |
|---|---|---|
| `tests/unit/gp04a-image-pipeline.test.ts` | 26 | the pipeline against real encoded bytes: limits, validation, privacy, geometry, transparency, animation, renditions |
| `tests/security/gp04a-media-security.test.ts` | 13 | content sniffing and the allow-list, SVG and executable refusal, name/content disagreement, size caps, metadata never surviving, decompression bombs, rendition key containment, external video hosts |
| `tests/integration/gp04a-media-delivery.test.ts` | 14 | the delivery route: `?w=` selection, crafted widths, per-rendition ETags, a rendition being exactly as private as its asset, cache headers, PDF forced to download, nosniff |
| `tests/unit/gp04a-section-sources.test.ts` | 23 | FIX-05 source rules, and that the process section follows its published records |
| `tests/e2e/gp04a-delete-dialog.spec.ts` | 7 | FIX-03, one click, on either build |
| `tests/e2e/gp04a-media-pipeline.spec.ts` | 11 | FIX-02 through the owner's screens, including replacement refusal |
| `tests/e2e/gp04a-process-section.spec.ts` | 11 | FIX-04 end to end in both languages |

Every fixture is generated at run time rather than committed. A committed binary proves
what one file happened to contain on the day it was added, and a test that reads it
cannot tell a pipeline regression from a corrupt checkout. Generating the input means
each assertion names the property it depends on — *this one carries GPS*, *this one is
3000 px wide*.

Three things learned while writing them, recorded in the tests themselves so the next
person does not repeat them:

1. **`pageHeight` belongs inside sharp's `raw` descriptor.** Passed at the top level,
   sharp 0.35 silently writes one tall still frame instead of an animation — and a test
   built on that fixture "proves" the pipeline flattens animation when it does not.
2. **GPS tags belong in `IFD3`**, libvips' GPS directory. A `GPS` key is accepted and
   silently dropped, which would leave a fixture with no coordinates to strip and an
   assertion that passes for the wrong reason. The coordinates are binary rationals, so
   the tests check the EXIF block rather than searching for the text "GPS".
3. **No absolute "the output is smaller than your upload" assertion exists**, and that
   omission is deliberate. A synthetic fixture is either noise, which WebP stores worse
   than PNG, or a repeating pattern, which PNG stores better than any lossy codec. Neither
   resembles a real screenshot, so such a number would be a property of the fixture.
   What is asserted is that the stored image is bounded and that a phone is sent a
   rendition under half the full-size bytes.

### Test concurrency

`playwright.config.ts` now pins `workers: 1`, overridable with `E2E_WORKERS`. Several
specs drive the real CMS against one development database — creating, publishing and
deleting records, toggling homepage sections, and reading the public pages and the
sitemap to check what a visitor sees. Run in parallel they read each other's writes, and
the failure looks like a product that would not come off the website rather than like a
race; that is exactly what happened once during this work. They also share one cached
admin session against a login endpoint rate-limited to 8 attempts per ten minutes.
Serialising within a file cannot fix contention **between** files, and Playwright has no
cross-file lock, so the worker count is the control. The whole suite takes about a minute
at one worker.

---

## 9. Final verification

Every figure below is from a run against the code as it now stands.

| Gate | Result |
|---|---|
| Unit, component, integration, security (`npm test`) | **14 files, 156 tests, all passing** (was 10 files / 80) |
| Application TypeScript (`npm run typecheck`) | clean |
| Test TypeScript (`npm run typecheck:test`) | clean |
| ESLint (`npm run lint`) | clean, 0 errors, 0 warnings |
| Production build (`npm run build`, webpack — the Hostinger path) | **succeeded.** Compiled in 9.5 s; TypeScript 7.7 s; 10 static pages generated; no warnings; `BUILD_ID` `W2eG1zQjEr4x8ebP-a_zl` |
| Playwright, GP-04A + GP-04 CMS specs, production build, 1 worker | **49 passed, 0 failed** |
| Playwright, full suite, production build | **112 passed, 124 skipped, 0 failed** |
| Playwright, GP-03 admin CRUD (incl. type-to-confirm), production build | 6 passed |
| Database backup and verified restore, final state | passed — §3 |
| Migration repeat-run safety | passed, three consecutive runs |

The 124 skips are structural, not avoidance: capture specs declare
`captureProjectOnly()` and skip under the mobile project because re-shooting identical
layouts at a 3× device scale adds no coverage and times out, and the GP-02B showcase
specs skip against a production build because that page 404s there **by design** — a page
of synthetic content must never be reachable on the real site. They are run with
`GP02_SHOWCASE=0`, which is an explicit declaration rather than a silent pass; the
default expects the showcase, so a genuinely broken one on a dev server still fails.

One failure during the first full-suite run was environmental: `gp03-admin-crud`'s
inquiry test refuses to create test data unless it can see a local `DATABASE_URL`, and
the Playwright process had not been given one. With it present the spec passes. It is a
guard working correctly, not a regression.

### Not claimed

- **No accessibility compliance claim.** Keyboard operation, focus management and focus
  restoration were verified for the delete dialog specifically. That is not a WCAG
  conformance statement for the panel or the site.
- **No field performance claim.** The pipeline bounds dimensions and produces smaller
  renditions, and the narrowest rendition is measurably a fraction of the full-size
  bytes. What that does to a real visitor's load time on a real connection has not been
  measured and is not asserted.
- **No production claim of any kind.** Nothing in GP-04A-R contacted a production
  database or bucket.

---

## 10. FIX-06 — FAQ reconciliation

GP-03 reported six FAQ records; GP-04 and the recovery check showed eight.

**Finding: the two additional records are verified test residue. They are not owner
content, and they are not an unexplained baseline change.**

| id | `is_active` | `sort_order` | `question_en` | created | updated |
|---|---|---|---|---|---|
| 1–6 | true | 1–6 | the owner's six questions | **2026-11-17 14:56:34** (all six, same second) | unchanged |
| 22 | **false** | **9001** | `ZZ GP-03 test — mxjdimr4 question` | 2026-12-11 19:23:13 | 19:23:15 |
| 23 | **false** | **9001** | `ZZ GP-03 test — mxjdiyyi question` | 2026-12-11 19:23:29 | 19:23:33 |

The evidence, in the order it was gathered:

1. **The titles match a generated test marker exactly.**
   `tests/e2e/gp03-admin-crud.spec.ts:31` builds `ZZ GP-03 test — ${Date.now().toString(36)}`,
   and `mxjdimr4` and `mxjdiyyi` are base-36 timestamps from 2026-12-11 19:23.
2. **`sort_order 9001` is that spec's literal**, at line 83, chosen to sort test records
   below everything real.
3. **The spec documents this failure mode.** Its own comment, lines 25–28: "A run that
   dies midway leaves its records behind… the marker carries a per-run id" — which is
   why two records from two different runs have two different ids.
4. **The sequence is at 27 with 20 ids missing.** Test FAQs 7–21 and 24–27 were created
   and cleaned up; only these two leaked, from two aborted runs 16 seconds apart.
5. **The owner's six share one creation timestamp to the second**, 24 days earlier — a
   seed, not hand entry.
6. **Re-running the same spec during GP-04A-R left nothing behind.** The count was still
   exactly two afterwards, confirming the cleanup works and that these came from earlier
   aborted runs.

**Impact: none to visitors.** `src/lib/data.ts:39` reads
`FROM faqs WHERE is_active ORDER BY sort_order, id`, both rows are inactive, and an
anonymous fetch of the live homepage contains no `ZZ GP-03` string.

**Nothing was deleted or modified.** Both rows are exactly as found.

### Closed — owner authorised, 12 December 2026

The owner approved deletion (GP-05 DECISION-01). Carried out at the start of GP-05:

| Step | Evidence |
| --- | --- |
| Target confirmed local | `127.0.0.1:5432/research_and_beyond` |
| Identity re-verified before acting | both still `is_active = false`, `sort_order 9001`, `question_en` beginning with the exact expected marker; the deletion script refuses on any mismatch and in fact refused once, on a first attempt that read the page text instead of the form field |
| Dependencies checked | no foreign key anywhere references `faqs`; no `homepage_sections` property and no published snapshot mentions either id or the marker |
| Record backup | `%LOCALAPPDATA%/ResearchAndBeyond-v2/record-backups/faqs-22-23-2026-12-12T17-07-16-431Z.json` — both rows in full, outside the repository |
| Database backup | `research_and_beyond-2026-12-12T17-08-03-729Z.dump` (111.6 KiB), taken first |
| Deleted through | the existing admin workflow — `/admin/faqs/<id>`, the panel's own confirmation dialog, `deleteFaq` server action. No SQL `DELETE` was issued by hand |
| After | **6 FAQs remain**, ids 1–6, all active, every one with `created_at = updated_at` — so none was edited. Ids 22 and 23 gone; no `ZZ`-marked FAQ anywhere |
| Unaffected | services 4, testimonials 4, inquiries 2, inquiry_files 1, admins 1, process_steps 4, homepage_sections 1 — all unchanged |
| Public | the live homepage contains no `ZZ GP-03` string |

**FIX-06 is closed.** All six GP-04A fixes are now complete.

> **One further row appeared afterwards, and was removed.** GP-05's final database
> verification found id 34, `ZZ GP-03 test — mxm8ohlg`, inactive, created 13 December 2026 at
> 19:31 by this same CRUD spec, which a flaky run left behind — the run is recorded as flaky
> in GP-05's first full Playwright pass. It was synthetic, explicitly labelled, inactive and
> never public, and was removed on the same guards (id, marker, inactive), with the exact row
> backed up outside the repository first. **Six legitimate FAQs remain, all active.**
>
> The lesson is not that the cleanup is broken but that an *aborted* run can still leak a
> labelled row, and that the spec's closing cleanup assertion is what catches it.
> See `GP-05-IMPLEMENTATION-REPORT.md` §3.

---

## 11. Documentation updated

| File | Change |
|---|---|
| `GP-04A-HARDENING-REPORT.md` | this document, new |
| `GP-04-DATABASE-MIGRATION-REGISTER.md` | migrations 0002 and 0003 registered; §5 Backup rewritten — the claim that restore "is not proved" is superseded by the verified evidence |
| `GP-04-MEDIA-SECURITY-AND-STORAGE.md` | the image pipeline, the sharp dependency, rendition privacy, and the replacement refusal |
| `GP-04-CMS-USER-GUIDE.md` | what happens to an uploaded image; why a live file cannot be swapped; the "How it works" steps as owner content; what an empty record choice does |
| `GP-04-PRODUCTION-MIGRATION-PLAN.md` | 0002 and 0003 in the ordered steps; the sharp install requirement; the restore gate restated |
| `GP-MASTER-MODULE-REGISTER.md` | GP-04 and GP-08 updated for GP-04A-R; table count corrected to 28 |
| `GP-RELEASE-ROADMAP.md` | Batch 4 updated; the pre-campaign restore gate corrected and a `sharp` gate added |
| `GP-04-IMPLEMENTATION-REPORT.md` | §7 kept as the record of GP-04, with the four items GP-04A closed struck through and attributed |

Two superseded statements in the product itself were corrected alongside the docs,
because a screen that contradicts the behaviour is worse than an out-of-date document:
the Media Library's replace panel no longer says "Every page using this item shows the
new file", and the post-replace confirmation no longer claims the website changed.

---

## 12. Standing restrictions, honoured

No production database contact or writes. No production R2 contact or mutations. No
destructive migration. No existing customer data modified — the two inquiries, their one
attachment, the four services, the four testimonials and the owner's six FAQs are
untouched. No privilege escalation: the application role still has neither `CREATEDB`
nor `SUPERUSER`, and the restore verifier works by creating its own throwaway cluster
instead. No credential printed at any point. No public upload path introduced. No
unrelated refactoring. **Nothing staged, committed, pushed or deployed** — `HEAD` is
still `6cca45f`, identical to `origin/main`, and `git diff --cached` is empty. No GP-05
work started.

---

## 13. Remaining blockers and limitations

1. **`zod <4.6.6`, high severity** (GHSA-mrhx-c7xc-m3w5). Pre-existing, unrelated to
   GP-04A, and the fix is a major version bump — out of scope here, and a release gate.
2. **Production migration of 0001, 0002 and 0003 is unperformed**, and production
   restore verification remains a separate gate. Both are release decisions.
3. ~~**FIX-06 awaits the owner's decision** on two inactive test FAQ records.~~
   **Closed** 12 December 2026 under GP-05 DECISION-01 — §10.
4. **The entire GP-04 and GP-04A body of work is uncommitted.** The verified checkpoint
   in §2 is a recovery measure, not version control. A Git checkpoint commit needs
   approval.
5. **No accessibility conformance or field performance claim** is made — §9.
6. **Hostinger compatibility is verified by resolution, not by deployment.** A clean
   Linux x64 / Node 22 production install was dry-run and resolves prebuilt binaries with
   no compiler; sharp has not been exercised on the server itself.
