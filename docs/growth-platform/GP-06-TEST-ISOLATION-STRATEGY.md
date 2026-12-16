# GP-06 — Automated test-data isolation

Status: implemented locally, verified against the current code state.
Scope: the Playwright end-to-end suite. The Vitest suites touch no database.

## The problem this replaces

Three `ZZ GP-03 test` FAQ records were found in the owner's development database over the
life of this project, each one left by a Playwright run that was interrupted or that failed
part-way through. The most recent was FAQ id 34.

The cause was not missing cleanup code. `tests/e2e/gp03-admin-crud.spec.ts` creates its FAQs
**through the admin panel** and deletes them at the end of the test, and it always has. The
cause is that cleanup at the end of a test only runs when the test reaches the end. A killed
process runs no `afterEach`, no `afterAll` and no `finally`, and `workers: 1` does not change
that — it serialises runs, it does not undo them. Any strategy built on "the test tidies up
after itself" has this hole in it by construction.

So the fix is not more cleanup. It is that a writing test should never be pointed at the
owner's data in the first place.

## The strategy

**One disposable PostgreSQL schema per test run.** The suite runs against a namespace named
`zz_e2e_<YYYYMMDDHHMMSS>_<6 hex>`, created at the start of the run and dropped at the end.
Everything the run writes — CMS records, inquiries, leads, activities, the administrator it
signs in as — lives inside that namespace. Dropping it removes all of it in one statement.

A schema rather than a database because the application role `rb_user` deliberately has
neither `SUPERUSER` nor `CREATEDB`, and GP-06 forbids granting it more. A schema gives the
same containment within the privileges the role already has.

The application and the test helpers are pointed at the namespace through the connection
string, not through application code:

```
postgresql://…/research_and_beyond?options=-c%20search_path=zz_e2e_20261214200457_981ebb
```

`options` is passed by libpq as a server startup option, so every statement on that
connection resolves names inside the namespace. **`public` is deliberately left off the
search path.** A write that should have gone to the namespace but somehow addressed the
owner's `faqs` does not quietly fall through to it — it fails with "relation does not exist",
loudly, in the test that caused it.

### Components

| File | What it is |
| --- | --- |
| `scripts/test-db.mjs` | The namespace library and its CLI: `create`, `drop`, `list`, `sweep`. |
| `scripts/e2e-isolated.mjs` | The run orchestrator: provision, start the app, run Playwright, tear down. |
| `tests/e2e/helpers/isolation.ts` | `requireIsolation()`, the guard each writing spec calls. |

### `npm run test:e2e:isolated`

One command does the whole run:

1. `assertLocalTarget()` — the target host must be `127.0.0.1`, `localhost` or `::1`, and
   `DATABASE_SSL=true` is refused. This is an **allow**-list, not a deny-list: a typo in a
   deny-list fails open, and the cost of failing open here is test rows in production.
2. Sweeps namespaces left by earlier interrupted runs (older than two hours).
3. Records the owner's own row counts for `faqs`, `services`, `testimonials`, `inquiries`,
   `inquiry_files`, `admins` and `process_steps`, plus a fingerprint of the FAQ identities
   (`id:is_active` for every row). A run that deleted one FAQ and added another would keep
   the count and still fail the fingerprint.
4. Creates the namespace and applies the baseline, the migrations, the seed content and the
   test administrator — by running `scripts/migrate.mjs`, `scripts/seed.mjs` and
   `scripts/create-admin.mjs` as child processes with `DATABASE_URL` overridden, rather than
   reimplementing setup. An isolated run therefore exercises exactly the same setup path the
   owner's own database went through.
5. Creates a temporary `UPLOAD_DIR` with `mkdtemp`, sets `STORAGE_PROVIDER=local` and
   `PUBLIC_UPLOADS_ENABLED=false`, so uploaded media lands in a directory that is deleted
   afterwards and no public upload surface is exposed.
6. **Deletes** `SMTP_*`, `R2_*`, `MAIL_FROM` and `AIVEN_*` from the child environment. They
   are deleted rather than overwritten with a dummy value: an adapter that reads a key and
   finds a placeholder may still attempt a connection, while one that finds nothing takes
   its disabled path — which is the behaviour under test. No mail leaves the machine and no
   object store is contacted.
7. Starts `next dev` on `E2E_PORT` (3141 by default, away from the owner's 3000 and 3200),
   waits for `/en` to answer, and runs the Playwright CLI against it.
8. Tears down in a `finally` block **and** on `SIGINT`: stops the application, removes the
   temporary upload directory, drops the namespace, and re-reads the owner's counts and FAQ
   fingerprint. A difference fails the run with a message naming what changed.

### The per-spec guard

`requireIsolation()` is called from `test.beforeAll` in every spec that creates records:

- `gp03-admin-crud.spec.ts`
- `gp04-owner-workflow.spec.ts`
- `gp04-public-pages.spec.ts`
- `gp04a-delete-dialog.spec.ts`
- `gp04a-media-pipeline.spec.ts`
- `gp04a-process-section.spec.ts`
- `gp05-crm-workflow.spec.ts`
- `gp06-consent-gate.spec.ts, gp06-tag-runtime.spec.ts` — writes `consent_records`, and in one check an inquiry

It does not trust `E2E_ISOLATED`. An environment variable says what somebody intended; the
question is what the database will actually do. So it issues `SHOW search_path` on the real
connection and accepts the run as isolated only when the session genuinely resolves to a
`zz_e2e_` schema, and only when the declared `E2E_DB_SCHEMA` agrees with it. Otherwise the
spec **skips**, with a message naming the reason and the command to use instead. Skipping is
the point: a spec that cannot clean up after itself should not run at all, rather than run
and leave rows behind.

Read-only specs — evidence capture, accessibility, contrast, performance, the public smoke
tests — are unaffected and still run with `npm run test:e2e` against the owner's own
development database.

### The override

`E2E_ALLOW_OWNER_DB=1` runs a writing spec against the owner's own local database on
purpose. It exists because the database is theirs; it prints a warning naming what it is
doing, and **no npm script sets it**, so nothing reaches it by accident. There is no
override for a non-local target: `assertLocalTarget()` refuses those outright, before any
spec is loaded.

## Recovering from an interrupted run

The worst case an interruption can produce is an orphan namespace holding only that run's
rows. It cannot contain anything of the owner's, because the owner's schema was never on the
connection's search path.

```
npm run test:db -- list                        # what is left, with table counts and a note
npm run test:db -- sweep --minutes 120 --dry-run
npm run test:db -- sweep --minutes 120
npm run test:db -- drop zz_e2e_…               # one namespace by name
```

`sweep` takes each namespace's age from the timestamp in its own name rather than from
catalogue metadata, so it cannot pull a namespace out from under a run in progress in
another terminal. `drop` refuses any name that does not begin with `zz_e2e_`. The next
isolated run sweeps automatically, so in practice an orphan is cleared by simply running the
suite again.

## What this does not do

- It does not make the writing specs runnable in parallel. `workers: 1` stays, for the
  reasons recorded in `playwright.config.ts`: within one namespace the specs still share one
  database and one rate-limited login.
- It does not isolate the Vitest suites, which need no isolation — they touch no database.
- It does not remove records that are already in the owner's database. Nothing in this batch
  deletes an existing record. The FAQ residue recorded in the GP-04A and GP-05 reports was
  dealt with before this strategy existed, and that deletion exceeded its authorization; it
  is not repeated here, and no further deletion is performed without explicit instruction.
- It is verified locally only. It has never been run against any deployed database, and
  `assertLocalTarget()` is there to keep it that way.

### One practical note from GP-06

The isolated runner starts its own `next dev` on port 3141 in the same project directory. Next
refuses a second development server in one directory, so a development server already running on
port 3000 has to be stopped first. When that happens the runner reports "the application did not
come up", stops cleanly, drops its namespace and leaves the owner's database untouched — the fix
is to stop the other server, not to retry.
