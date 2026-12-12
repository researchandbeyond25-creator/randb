# GP-04 — Production migration plan

**Nothing in this plan has been executed.** GP-04 and GP-04A were authorised for local
and isolated development databases only. This document is the request for approval, not a
record of work done.

The production database is the Aiven-managed PostgreSQL instance in Singapore. The
production object store is the private Cloudflare R2 bucket. Both are untouched.

**Last updated:** 12 December 2026, by GP-04A-R. There are now **three** migrations to
apply, not one, and §2.2 no longer needs a `CREATEDB` role.

---

## 1. What has to happen, in order

| Step | Action | Reversible |
| --- | --- | --- |
| 1 | Take a verified production backup | — |
| 2 | Apply migration `0001-cms-foundation` | No (additive, so nothing to reverse) |
| 3 | Apply migration `0002-process-steps` | No (additive) |
| 4 | Apply migration `0003-media-derivatives` | No (additive) |
| 5 | Confirm the four existing services still render | — |
| 6 | Confirm the four process steps seeded, published, with snapshots | — |
| 7 | Confirm the deployment host installed `sharp` | — |
| 8 | Deploy the application build | Yes, by redeploying the previous build |
| 9 | Confirm the public site is unchanged | — |
| 10 | Hand the panel to the owner | — |

All three migrations are applied by one `npm run db:migrate`; they are listed separately
because each should be confirmed before the next matters.

The migration steps and the deploy are separate on purpose. All three migrations are
additive and the old code ignores the new tables and column, so the schema can go first
and be verified before any code depends on it.

---

## 2. Before anything is applied

**2.1 Confirm the target.** Print the host, port and database name of the connection the
migration will use and read them back against the Aiven console. The migration runner
prints its target before acting. Do not proceed on an assumption about which database an
environment file points at.

**2.2 Take a verified backup.** Not the one Aiven takes on a schedule — one taken
deliberately, now, and proved to restore:

```
npm run db:backup          # against the production connection, read-only
npm run db:verify-restore  # against the dump file, which is all it reads
```

This no longer needs a `CREATEDB` role or a maintenance connection string. The verifier
creates its own throwaway PostgreSQL cluster with `initdb`, restores into that, inspects
it and deletes it. It never connects to the source database, so running it cannot affect
production. The procedure was proved end to end against the fully-migrated development
database — see the migration register §5 and `GP-04A-HARDENING-REPORT.md` §3.

Two things to adjust for a production dump before trusting the output:

- `EXPECTED_TABLES` in `scripts/db-verify-restore.mjs` is **28**. If production carries
  tables this project does not know about, that check will report a mismatch; read it
  rather than overriding it.
- The row-count and content checks are written for the development baseline. Compare the
  restored counts against the §2.3 numbers you recorded, not against the ones in the
  register.

**An unverified backup is not a rollback plan.** If the verify pass cannot be run, stop
and resolve that first.

**2.3 Note the row counts** of `services`, `testimonials`, `faqs`, `inquiries` and
`admins`. These are the numbers to compare against afterwards.

**2.4 Check TLS.** The production connection uses a verified TLS connection with a CA
certificate. The migration runner uses the same `pg-config` as the application, so it
inherits that configuration; it does not relax it. Confirm `DATABASE_SSL` and the CA
variable are present in the environment the migration runs in.

---

## 3. Applying the migration

```
npm run db:migrate
```

Expected output: `0001 cms-foundation`, `0002 process-steps` and
`0003 media-derivatives` applied, then `Database is up to date.`

The runner applies each file in a single transaction. If one fails, nothing from that file
is left behind; earlier files in the same run stay applied, which is safe because each is
independently additive.

### What it will do to production data

**0001 — only this, and only to `services`:**

1. Give each existing service a slug derived from its title (id appended on collision).
2. Give each service that is currently `is_active` a `published_snapshot` of its current
   values and a `published_at`.

The second is the step that matters. Without it, the new code — which reads published
snapshots — would show no services at all. Verify immediately afterwards:

```sql
SELECT count(*) FROM services WHERE is_active AND published_snapshot IS NOT NULL;
```

This must equal the number of active services. If it does not, **do not deploy the new
build**; the homepage would lose its services section.

**0002 — seeds four `process_steps` rows** into the table it has just created, as
published and with their snapshots filled, so the "How it works" section shows exactly
what it shows today. Verify:

```sql
SELECT count(*) FROM process_steps
 WHERE status = 'published' AND published_snapshot IS NOT NULL;
```

This must be 4. If it is 0, the section would be empty after the deploy. The seed is
guarded on the table being empty, so re-running cannot duplicate the rows — or resurrect
a step the owner later deletes.

**0003 — writes to no row.** It adds `media_assets.derivatives` with a default of `[]`,
so every existing row is valid without a backfill. Existing images keep their original
bytes and are served exactly as before.

### What it will not do

They drop nothing, rename nothing, and change no other existing value. They do not touch
`inquiries`, `inquiry_files`, `admins`, `settings`, `testimonials` or `faqs` at all. No
existing media object is read, re-encoded, moved or rewritten.

---

## 4. Deploying the build

The build configuration is unchanged and still Hostinger-compatible: `next build
--webpack`, verified in this work.

### New install requirement: `sharp`

GP-04A added `sharp` at a pinned `0.35.5` to `dependencies`. **The deploy must install it,
and must not be run with `--omit=optional`.** Image uploads fail without it, by design:
they do not fall back to storing the original file, because storing the original is the
privacy problem the pipeline exists to prevent.

Checked for this host:

| | |
| --- | --- |
| Node | requires `>=20.9.0`; the host runs 22 ✔ |
| Binaries | `@img/sharp-linux-x64` and `@img/sharp-libvips-linux-x64` are **prebuilt** — no compiler, no `node-gyp`, no system libvips ✔ |
| Lockfile | records all 28 `sharp`/`@img` packages for every platform, so a Linux install resolves without re-resolving ✔ |
| Verified by | `npm ci --dry-run --omit=dev --os=linux --cpu=x64 --libc=glibc` → 71 packages, binaries included |

This is verified by **resolution, not by deployment**. Confirm on the host after install:

```
node -e "console.log(require('sharp').versions)"
```

It should print a libvips version. If it throws, stop before handing the panel over —
uploading an image will fail.

### Environment variables to set before the first deploy

| Variable | Needed for | If absent |
| --- | --- | --- |
| `STORAGE_PROVIDER=r2` | Media files in the private bucket | Falls back to local disk, which on a managed host is not durable |
| `MAX_MEDIA_MB` | Upload size cap | Defaults to 10 |
| `SITE_URL` | Canonical URLs, hreflang, sitemap | The sitemap returns empty and canonical links are omitted |

`SITE_URL` deserves attention: the metadata routes are `force-dynamic` specifically so
this is read at request time rather than baked in at build time, but it must be present.

### R2 preparation

The media library writes under the `media/` prefix, which the bucket has not used before.
Nothing needs creating in advance — the first upload creates it. Inquiry attachments
remain under `inquiries/`. No existing object is read, moved or rewritten.

Each uploaded image now writes **more than one object**: the stored WebP plus a
`<stem>-<width>w.webp` sibling per rendition. They share the `media/` prefix and the
bucket stays private; every read still goes through `/api/media/[id]`.

---

## 5. After deploying

Check these in order. Each is a thing a visitor would notice.

1. `/` and `/en` return 200 and show the services, process, about, FAQ and consultation
   sections exactly as before.
2. `/services` and `/en/services` list the four services; each slug opens a detail page.
3. `/products`, `/projects`, `/case-studies` return 200 and say plainly that there is
   nothing yet. They must not 404 and must not promise content.
4. `/sitemap.xml` lists the homepage, both languages, the policy pages and the four
   services — and nothing that is not published.
5. `/admin` signs in with the existing credentials and shows the new sections.
6. `/dev/showcase` and `/admin/dev/*` return **404**. These are development-only and must
   stay unreachable in production.
7. An uploaded but unused image returns 404 at `/api/media/<id>` to a signed-out request —
   and so does every width, e.g. `/api/media/<id>?w=480`.
8. Upload a test image in the panel. It must come back as **WebP**, with renditions
   listed, and with no camera, author or location information in the delivered bytes. If
   the upload fails, `sharp` did not install — see §4.
9. The "How it works" section shows the same four steps, in the same order, in both
   languages.

---

## 6. Rolling back

| If | Then |
| --- | --- |
| The migration fails | Nothing was applied; investigate and retry |
| The migration succeeded but the site is wrong | Redeploy the previous build. The new tables are simply unread; the old code does not know about them |
| Services disappeared from the homepage | The snapshot backfill did not take. Redeploy the previous build, then fix the backfill before trying again |
| The "How it works" section is empty | 0002's seed did not take. Redeploy the previous build, which uses the built-in wording, then investigate |
| Image uploads fail | `sharp` is missing or did not load. Install it on the host; the previous build did not resize images, so redeploying it restores uploads at the cost of the privacy stripping |
| Data loss is suspected | Restore the §2.2 backup into a fresh database, compare, and only then decide |

There is no reversing migration, and one is not provided. Writing a script that drops the
CMS tables would, by the time anyone wanted it, mean dropping the owner's own content.

---

## 7. Content, after the migration

The migration creates no business content. **Fabricated records were explicitly out of
scope**, so after a production migration the site shows:

- The real services, as today.
- The real testimonials and FAQs, as today.
- The same four "How it works" steps as today, now as owner-editable records.
- The approved three capability pillars, from the built-in fallback.
- The built-in hero, footer and navigation wording, until the owner publishes their own.
- No products, projects or case studies, and those sections left out rather than empty.

The site is therefore not worse than it is today at any point, and gets better as the
owner fills it in. The order to do that in is the last section of the CMS user guide.

---

## 8. Approval needed

This plan requires explicit owner approval before any step is taken, because steps 2–4
write to the production database. Neither GP-04's nor GP-04A's authorisation included it.

### Gates still open before a release

| Gate | Status |
| --- | --- |
| Production backup, and a restore of it proved | Procedure now exists and is proved locally; **not run against production** |
| Production migration of 0001, 0002, 0003 | Not applied |
| `sharp` confirmed working on the host | Verified by resolution only |
| `zod < 4.6.6` (high, GHSA-mrhx-c7xc-m3w5) | Open. Pre-existing and unrelated to GP-04A; the fix is a major version bump |
| Git checkpoint commit of all GP-04 and GP-04A work | Not done — nothing is staged or committed, and approval is needed |

See `GP-04A-HARDENING-REPORT.md` §13 for the full list.
