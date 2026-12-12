# GP-04 — Media security and storage

How the media library stores files, who can read them, and what it refuses.

**Last updated:** 12 December 2026, by GP-04A-R. Images are now processed on upload —
§4A is new, and §7's "no image processing" limitation is superseded.

---

## 1. Two namespaces that never meet

The site already stored confidential inquiry attachments. GP-04 adds website media. They
are kept apart by prefix, by route and by permission check:

| | Inquiry attachments | Website media |
| --- | --- | --- |
| Object prefix | `inquiries/…` | `media/…` |
| Route | `/api/admin/files/[id]` | `/api/media/[id]` |
| Who may read | Signed-in administrator only | Administrator always; a visitor only if a **published** record uses it |
| Uploaded by | The inquiry form (currently disabled) | Administrator only |
| Listed in the media library | Never | Yes |

`MEDIA_PREFIX = 'media'` is the only prefix the media library writes, and the media
reader never resolves a key outside it. An inquiry attachment's key cannot be reached
through `/api/media/[id]`, because that route resolves an id through `media_assets`,
which holds no inquiry rows.

---

## 2. What makes a file public

Nothing about an upload makes it public. A media asset is readable by a visitor only
while it appears in the `published_media` view, which is derived — on every request —
from the published snapshots of every content table.

So:

- Upload an image and do nothing else → not public.
- Attach it to a **draft** product → not public.
- Publish that product → public.
- Edit the product to use a different image, without publishing → the old image stays
  public (correct: it is still on the live page) and the new one is not.
- Unpublish or delete the product → not public again.

This is the answer to "draft and private media must not become publicly accessible
merely because their URLs are known": the URL is not the permission. `/api/media/<id>`
for an unused asset returns **404** to a visitor and the file to an administrator. 404
rather than 403, so an anonymous caller cannot use the response to learn that an asset
with that id exists.

Verified end to end in `tests/e2e/gp04-owner-workflow.spec.ts`: an uploaded, unused
image is fetched successfully by the administrator and returns 404 to an anonymous
request at the same URL.

**A rendition is exactly as private as its asset.** `/api/media/<id>?w=480` resolves the
same id through the same `published_media` check before it looks at the width, so every
width of an unused asset 404s to a visitor too. The width is matched against the
`derivatives` list recorded on the row and is **never used to build a storage key**, so a
crafted `?w=` value cannot address an object; an unknown width falls back to the
full-size image rather than guessing. Each rendition carries its own ETag, so a browser
cannot be served one width's bytes under another width's cache entry. Verified in
`tests/integration/gp04a-media-delivery.test.ts`.

---

## 3. Storage back end

`STORAGE_PROVIDER` selects it:

- `local` (the development default) — files are written under `UPLOAD_DIR`, in
  `media/<folder>/<random-hex>-<safe-name>`.
- `r2` — files are written to the private Cloudflare R2 bucket under the same key shape.

The bucket is private in both cases: no object is served directly to the internet. Every
read goes through `/api/media/[id]`, which applies the rule in §2. There is no public
bucket URL to leak, and no signed-URL scheme whose expiry could be mishandled.

All GP-04 development and verification ran against **local disk storage** with a local
database. The production R2 bucket was not contacted, listed or modified, and no
production object was touched.

---

## 4. What an upload must survive

`checkMediaUpload` runs before anything is written:

1. **Size.** Over `MAX_MEDIA_MB` (default 10) is refused.
2. **Content sniffing.** The file's leading bytes decide its type. The claimed
   `Content-Type` and the file extension are not trusted.
3. **Allow-list by sniffed type.** Only `png`, `jpg`/`jpeg`, `webp`, `gif`, `avif` and
   `pdf` are accepted.
4. **Extension agreement.** The stored extension is derived from the sniffed type, not
   copied from the upload, so `invoice.pdf.png` cannot be stored as something it is not.
5. **Key safety.** The generated key is checked against `isSafeObjectKey` before any
   write, and the original name is reduced to `[A-Za-z0-9._-]`. A name containing `..`
   or a path separator cannot produce a traversing key.

### Refused on purpose

- **SVG.** An SVG is a script-capable document. Accepting one means either sanitising it
  correctly for every browser or serving it from an isolated origin. Neither exists here,
  so the format is refused rather than half-handled.
- **HTML, JS, and executable formats.** Same reasoning, with no upside.
- **Video files.** Large video is not stored. A video is registered as an approved
  external URL instead (`youtube.com`, `youtu.be`, `vimeo.com`, `player.vimeo.com`).
  Nothing is fetched from that URL on the server, so this cannot be turned into a
  request-forgery primitive. No other host is accepted.

### Not implemented

- **Public customer uploads.** The brief forbids them and nothing here enables them. The
  public inquiry form still accepts no attachment, and the privacy policy still says so.
- **Remote image import by URL.** Unrestricted server-side fetching is exactly the
  primitive the brief says to prevent, so there is no "import from URL" feature.

---

## 4A. Image processing — what happens to an uploaded image

Added by GP-04A FIX-02. An uploaded image is not stored as it arrived.
`src/lib/cms/image-pipeline.ts` decodes it, strips it, re-encodes it, and produces
smaller renditions. **The bytes the owner uploaded are discarded.** Nothing reaches
storage without passing through this.

| Step | What it does | Why it matters here |
| --- | --- | --- |
| Header probe | Reads dimensions before any decode | An oversized image is refused with its real size named, rather than being decoded to find out |
| Pixel cap | Refuses more pixels than the cap allows; counts across frames for an animation | A 20 MB decompression bomb is a few hundred KB on disk; the cap is the defence, and `limitInputPixels` is carried on **every** pass that decodes |
| Full decode | The image must genuinely decode | A file that only looks like a PNG is refused |
| Metadata removal | EXIF, GPS, device, author, IPTC and XMP are dropped | A photograph taken on a phone carries the owner's **location**. Publishing it unprocessed publishes that |
| Orientation | The EXIF rotation is applied, then the tag removed | The image is stored the way it looks, and nothing rotates it a second time |
| Re-encode | WebP, quality chosen by what the source was; alpha preserved, not flattened | Smaller, with one output format to reason about |
| Renditions | Narrower widths written as `<stem>-<width>w.webp` siblings; never wider than the source | A phone card is not sent a 2400 px file |

The removal is verified in the **raw stored bytes**, not only in parsed metadata, for the
primary image and for every rendition — `tests/unit/gp04a-image-pipeline.test.ts` and
`tests/security/gp04a-media-security.test.ts`, 39 tests between them.

Deliberate limits, recorded so they are not mistaken for gaps:

- **Animations get no renditions.** Resizing an animation means re-encoding every frame;
  the file stays animated and is served at one size.
- **PDFs are not processed.** There is no safe re-encoding of a document here, and
  rewriting one risks breaking a file the owner needs exactly as issued. A PDF is served
  with `Content-Disposition: attachment` and `X-Content-Type-Options: nosniff`.
- **No backfill.** Assets uploaded before migration 0003 keep their original bytes and no
  renditions. Re-encoding them is a content change and therefore the owner's to make.

### Dependency requirement

The pipeline uses **`sharp`, pinned at `0.35.5`** in `dependencies`. It was previously
reached transitively through `next`, which lists it under `optionalDependencies` — so an
install run with `--omit=optional`, or a Next upgrade that dropped it, would have left the
import unresolvable at runtime with nothing in `package.json` to explain why.

A clean production install for the deployment target resolves prebuilt binaries, so the
server needs **no compiler, no `node-gyp` and no system libvips**:

```
npm ci --omit=dev --os=linux --cpu=x64 --libc=glibc
→ sharp 0.35.5, @img/sharp-linux-x64 0.35.5, @img/sharp-libvips-linux-x64 1.3.4
```

`sharp@0.35.5` requires Node `>=20.9.0`; the host runs Node 22. If `sharp` is ever
missing at runtime, image uploads fail — they do not silently fall back to storing the
original, because storing the original is the privacy problem this exists to prevent.

---

## 5. Write paths

Every media write is a server action behind `requireAdmin()`:

| Action | Does |
| --- | --- |
| `uploadMedia` | Checks and stores a new file, then the row |
| `addVideoMedia` | Registers an approved external video URL |
| `updateMediaDetails` | Edits name, folder, ALT text and captions |
| `replaceMedia` | Swaps the file, keeping the id and every reference to it — **refused while the asset is public**, see below |
| `removeMedia` | Deletes the object and the row |

The HTTP API for media is read-only (`GET /api/admin/media`, administrator only,
`Cache-Control: private, no-store`). There is no write endpoint, so there is no second
path into storage that would need its own permission checks.

Three integrity rules:

- **Store, then record; undo on failure.** If the metadata row cannot be written, the
  stored object is removed again — including any renditions written alongside it. A file
  with no row would be invisible to the library and impossible to clean up through it.
  On a replacement, the old object and its renditions are removed only **after** the row
  points at the new ones.
- **Removal is blocked while something uses it.** `media_usage` is consulted first, and
  the screen says which records use the asset. This prevents a published page losing its
  image because the asset was tidied away.
- **Replacement cannot bypass publication.** Added by GP-04A FIX-02. A snapshot stores
  the media **id**, and `published_media` grants access by id — so swapping the bytes
  behind a published asset used to change the live website the instant the file was
  uploaded: no preview, no publish step, no way back. `replaceMediaFile` now checks
  `isMediaPublic(id)` first and refuses, naming the route that does respect the
  lifecycle: upload the new file as its own asset, point the record at it, then publish.
  Verified end to end in `tests/e2e/gp04a-media-pipeline.spec.ts` — the refusal holds and
  the public bytes do not change.

---

## 6. Accessibility of media

ALT text lives on the asset, once, in both languages — not on each use. A content form
that selects an image shows a warning at the point of use when the asset has no
description, and the library marks such assets. The text is edited in the library, so one
asset cannot end up with three contradictory descriptions.

Decorative images are allowed to have empty ALT text; the field says so rather than
forcing a word in.

---

## 7. What is not claimed

> **Superseded.** This section previously read "No image processing. Nothing is resized,
> re-encoded or stripped of metadata. An uploaded photograph keeps its EXIF data, which
> can include a location." GP-04A FIX-02 closed that gap — see §4A.

- **No virus scanning.** Uploads are administrator-only, which is the mitigation. Images
  are now fully decoded and re-encoded, which incidentally means a file that is not
  really an image never reaches storage — but that is a side effect, not a scanner.
- **No CDN.** Files are served by the application. At the current scale this is correct;
  it is not a claim about performance under load.
- **No field performance claim.** The pipeline bounds dimensions and the narrowest
  rendition is measurably a fraction of the full-size bytes. What that does to a real
  visitor's load time on a real connection has not been measured.
- **No processing of PDFs, and none of pre-0003 assets** — both by design, §4A.
