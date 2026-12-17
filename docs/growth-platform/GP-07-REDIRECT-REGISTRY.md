# GP-07 — The redirect registry

**Batch:** GP-07, Campaign Ready Release v1.0, Batch 7. **Module:** GP-15.
**Date:** 2026-12-17. **Local development only.**

---

## 1. Where a redirect is applied, and why not in the proxy

Next 16's proxy (the former middleware) is the obvious place and the wrong one here: the
proxy runtime has **no database access by design**, so resolving an owner-editable registry
there would mean either a network call on every request or a stale snapshot. Instead a
redirect is resolved when a request has already failed to match a route — in
`src/app/not-found.tsx`, which runs in Node with the database available.

Three consequences, each a property rather than a workaround:

* **A redirect costs nothing on a normal request.** Only a 404 pays for the lookup, and that
  lookup is one indexed read on a unique column. Measured at well under 25 ms per miss
  against a local server (`tests/integration/gp07-redirects.test.ts`).
* **A redirect can never shadow a real page.** If the path resolves to something, the page
  wins. Combined with the reserved-prefix CHECK in migration 0010, the registry cannot take
  the admin panel, the API or an asset route offline — not by mistake and not deliberately.
* **The status codes available are 307 and 308.** A server component redirects through
  Next's `redirect()` / `permanentRedirect()`, which emit 307 and 308: the method-preserving
  equivalents of 302 and 301, and what a crawler treats as temporary and permanent
  respectively. The registry stores whichever of the four the owner chose; the resolver maps
  301/308 to permanent and 302/307 to temporary; **the admin screen says exactly this**
  rather than implying a literal 301 is sent.

---

## 2. The data

`url_redirects` (migration 0010):

| Column | Rule |
| --- | --- |
| `source_path` | unique; must start with `/`; may not begin with a reserved prefix |
| `destination` | must start with `/`; may not start with `//`; may not carry a scheme |
| `status_code` | one of 301, 302, 307, 308 |
| `is_enabled` | a disabled rule is kept and does nothing |
| `note` | why the rule exists |
| `hit_count`, `last_hit_at` | counted when the rule fires |

Reserved prefixes refused by the CHECK: `/admin`, `/api`, `/_next`, `/dev`, and the asset
routes. Self-loops (`destination` = `source_path`) are refused by the CHECK as well.

`url_redirect_revisions` records every write with an `operation` of `created`, `updated` or
`deleted`. The delete path writes its final `deleted` revision **inside the same
transaction** as the delete, and `redirect_id` is `ON DELETE SET NULL`, so the history
survives the rule it describes.

---

## 3. Open redirects

**Not expressible.** The destination column's CHECK refuses an absolute URL, a
protocol-relative `//host` and anything carrying a scheme; `validateRedirect` in
`src/lib/seo/redirects.ts` refuses the same three with a readable message before the write
is attempted. Both layers are tested directly:
`tests/integration/gp07-redirects.test.ts` asserts that `https://example.com/phish` and
`//example.com/phish` are both rejected at the database.

---

## 4. Loops, chains and duplicates

| Problem | When it is caught | What happens |
| --- | --- | --- |
| duplicate source | write time | refused: "A redirect for /x already exists." |
| self-loop | write time, by CHECK and by validator | refused |
| two-rule loop (`a→b`, `b→a`) | write time | refused with both paths named |
| chain (`a→b`, `b→c`) | reported, not refused | listed on the redirects screen as a chain, with advice to point the first rule at the final destination |

A chain is reported rather than refused because `a→b` and `b→c` are both individually
reasonable — an owner who has moved a page twice has not made a mistake. What they have made
is a redirect that costs two requests, and the screen says so.

`resolveRedirect` **follows at most one hop**. If a destination is itself a source, the
request is sent to that destination anyway and the second hop resolves on the next request.
Following a chain server-side would turn one bad pair of rows into an unbounded loop inside a
single request.

---

## 5. Both languages

A rule written for `/old-service` also moves `/en/old-service`: they are the same page in two
languages, and an owner writing the rule is thinking about the page. When the request was
the English form and the destination is a Bangla path, `/en` is prefixed to the destination,
so a visitor is not thrown into the other language by a redirect.

---

## 6. Verification

`tests/integration/gp07-redirects.test.ts` — 11 tests, run against a disposable `zz_e2e_*`
namespace built by the same migrate path the owner's database went through:

1. an enabled rule resolves, with 301 mapped to permanent;
2. a 302 rule resolves as temporary, query string stripped;
3. the English form maps to the English destination;
4. a disabled rule is ignored;
5. hits are counted without affecting the answer;
6. an external and a protocol-relative destination are both refused;
7. a rule over `/admin`, `/admin/leads`, `/api/inquiries` or `/_next/static/x` is refused;
8. a self-pointing rule is refused;
9. a duplicate source and a would-be loop are both refused before the write;
10. a chain is reported and is not walked by the resolver;
11. a revision survives the deletion of its rule.

Plus a bound on lookup cost on a miss, which is the path that matters: every 404 pays it.

No redirect was written to the owner's database. The brief forbids mutation tests against the
ordinary owner-preview database, and the behaviour needs a controlled fixture anyway.
