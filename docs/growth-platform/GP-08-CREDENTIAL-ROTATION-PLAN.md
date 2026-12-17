# GP-08.3 — Credential Rotation Plan

**Stage gate:** GP-08.3. **Nothing in this plan has been executed.** No credential was rotated,
read, printed or tested while writing it, and this document contains no secret value — only
names, locations and an order of work. Rotation is the owner's own act.

**Why this is a release blocker, not a recommendation.** Credentials for this project were
handled outside the repository during earlier batches — pasted into chat windows, env transfer
files and a hosting panel. A credential that has been handled that way must be assumed exposed,
and a secret scanner finding nothing does not clear it: the scanner proves the value is not in
the repository, not that nobody else has it. `scripts/cloud-preflight.mjs` therefore **fails by
default** with:

> RELEASE BLOCKER: the credentials previously handled outside the repository have not been
> recorded as rotated and verified.

It is cleared only by the owner setting `CREDENTIALS_ROTATED_VERIFIED=true` in the production
environment after doing the work below — a deliberate, recorded act rather than a check that
quietly passes.

---

## 1. What must be rotated

| # | Credential | Where it lives | Who depends on it | Rotation owner |
| --- | --- | --- | --- | --- |
| 1 | **Aiven PostgreSQL application password** | `DATABASE_URL` | the application, migrations, backups | Aiven console |
| 2 | **`SESSION_SECRET`** | production environment | every administrator session cookie | Generated locally; 32+ random bytes |
| 3 | **Owner administrator password** | `admins.password_hash` (bcrypt) | the owner's own sign-in | Changed from inside the panel, or `scripts/create-admin.mjs` |
| 4 | **R2 access key id + secret** | `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` | media upload and private download | Cloudflare dashboard |
| 5 | **SMTP password** | `SMTP_PASS` | administrator email and lead notifications | Mail provider panel |
| 6 | **Any Aiven service user created during migration** (`AIVEN_APP_USER`) | migration-era env files only | nothing in production | Aiven console — **delete rather than rotate** if unused |

Advertising destinations hold **no** access token in this system: GP-06 deliberately stores no
plaintext advertising token in CMS settings, so there is nothing to rotate there. If a token is
introduced later it joins this table.

## 2. Order of work, and why this order

Each step is reversible until the one after it, and nothing is deleted until its replacement has
been proven.

1. **Session secret first.** Rotating it invalidates every existing administrator session, which
   is the cheapest step to recover from (sign in again) and the one that most limits the damage
   of an old cookie. Generate, set, restart, sign in. *Dependency: none.*
2. **Owner password.** Changing it bumps the stored password version, which this application
   treats as a session invalidator in its own right, so do it immediately after the secret while
   the owner is already signing in. *Dependency: a working sign-in from step 1.*
3. **Database password.** Create the new password in Aiven, update `DATABASE_URL`, restart,
   confirm the application reads and writes, then retire the old one. *Dependency: a maintenance
   window — the application cannot serve between the change and the restart.*
4. **R2 keys.** Create a **second** key pair, update the environment, restart, verify an upload
   and a private download round trip (`npm run cloud:verify-r2`), then delete the old pair. Never
   delete first: a single-key rotation means a window where media cannot be served.
   *Dependency: step 3's restart is a good moment to combine.*
5. **SMTP password.** Rotate, update, restart, send exactly one test message to an internal
   address (`npm run mail:verify`). Never to a customer. *Dependency: none, but it is last
   because mail failure degrades gracefully — an inquiry still saves when mail cannot be sent.*
6. **Delete migration-era service users and env files.** Including the local secrets transfer
   file kept outside the repository. *Dependency: everything above verified.*

## 3. Configuration that must be updated with each rotation

| Rotated | Also update |
| --- | --- |
| Database password | production `DATABASE_URL`; the owner's private backup command; nothing in this repository |
| Session secret | production `SESSION_SECRET` only |
| Owner password | nothing — it lives as a hash in the database |
| R2 keys | `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` |
| SMTP password | `SMTP_PASS` |

No credential belongs in the repository, in a migration document, in a log, or in a screenshot.
The frozen release archive carries **configuration templates with empty values only**.

## 4. Verification after each step

| Step | Verified by | Evidence to record |
| --- | --- | --- |
| 1 session secret | sign in; confirm an old cookie is refused | screen, not the value |
| 2 owner password | sign in with the new password; confirm the old one fails | same |
| 3 database | `node --env-file=<prod env> scripts/cloud-preflight.mjs` | its printed host/user/database lines and TLS verification |
| 4 R2 | `npm run cloud:verify-r2` | the probe object's round trip, then its deletion |
| 5 SMTP | `npm run mail:verify` to one internal address | the message id and the recipient, which is internal |
| 6 cleanup | the old users and files no longer exist | a list of what was removed |
| all | `cloud-preflight.mjs` again with `CREDENTIALS_ROTATED_VERIFIED=true` | **PREFLIGHT PASSED** |

## 5. Rollback considerations

* **Session secret and owner password** — no rollback is needed; the worst case is signing in
  again. Keep the previous owner password out of the new one's reuse.
* **Database password** — the old password can be restored in Aiven until it is retired. Retire
  it only after a successful read **and** write from the running application.
* **R2 keys** — the old pair stays valid until deleted, which is the entire reason for the
  create-verify-delete order. If the new pair fails, revert the two environment values and
  restart.
* **SMTP** — same shape: keep the old password until one message has been delivered with the new
  one.
* **What cannot be rolled back** — a deleted service user, and a credential that has already
  been used by somebody else. Rotation reduces the window; it does not close a breach that has
  already happened. If there is reason to believe a credential was used, that is an incident,
  not a rotation.

## 6. Stop conditions

Stop and report, rather than continuing, if: the preflight reports a loopback database host
after the change; TLS verification fails after the password change (that is a CA or hostname
problem, not a password problem); an R2 round trip fails with the new key; the owner cannot sign
in after step 2; or any step would require putting a credential anywhere inside this repository.

---

GP-08.3 ends with `CREDENTIALS_ROTATED_VERIFIED=true` set in production **by the owner** and a
passing preflight. It authorizes nothing after itself: GP-08.4's migration rehearsal is a
separate gate.
