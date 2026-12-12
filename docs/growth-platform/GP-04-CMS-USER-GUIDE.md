# Managing the Research & Beyond website

A guide for the owner. Nothing in here needs a developer, a code change or a deployment.
Everything is done by signing in at `/admin`.

---

## The one rule that explains everything

**Saving is private. Publishing is public.**

Every record you edit has two versions: the one you are working on (the *draft*) and the
copy that visitors see (the *published* version). Pressing **Save as draft** changes only
your copy. Visitors keep seeing what they saw before until you press **Publish**.

This means you can leave something half-finished for a week, in the middle of the working
day, with no risk at all. It also means that if you edit a live page and forget to
publish, the website will not have changed. The editor tells you when that has happened:

> Your edits are saved but not published. Visitors still see the version published
> 11 Dec 2026, 18:40. Publish below when you are ready.

The small label next to each record's name is always the truth:

| Label | Means |
| --- | --- |
| **Draft — not on the website** | Nobody outside the panel can see this |
| **On the website** | Visitors see exactly this |
| **Edited since publishing** | Visitors see the older version; yours is waiting |
| **Archived** | Off the website and out of the list, but kept |

---

## Both languages, always

The website has a Bangla page and an English page. Most fields come as a pair. If you
fill in only one language, that text is shown on both pages — so a half-translated record
is never a half-empty page. It is better to write good Bangla and leave English empty than
to leave both thin.

---

## Media library — `/admin/media`

Put a picture here first, then choose it from wherever you need it. The same picture used
in four places is one file and one description.

**To add a picture:** choose the file, give it a name you will recognise, write a short
description in both languages, and press Upload.

**The description matters.** It is read aloud to anyone using a screen reader, and shown
if the image fails to load. Leave it empty only for pure decoration. The library marks
any image without one.

**Accepted:** PNG, JPG, WEBP, GIF, AVIF and PDF, up to 10 MB. The file is checked by its
actual content, not by its name.

**What happens to a picture when you upload it.** It is not stored the way it arrived.
The website rebuilds it, and this is deliberate:

- **Hidden information is removed.** A photo from a phone or camera quietly carries the
  camera model, the date, often the photographer's name, and frequently the **exact
  location where it was taken**. Putting such a file on a website publishes all of that.
  The website strips it before storing anything.
- **It is converted to WEBP**, a smaller modern format every current browser reads. The
  file you see in the library is the converted one, whatever you uploaded.
- **Very large pictures are made smaller.** Nothing is ever enlarged — a small picture
  stays its own size.
- **Smaller copies are made for phones**, so a visitor on mobile data does not download a
  desktop-sized photo. This is automatic; there is nothing to set.
- **If the picture is too big to handle, you are told its actual size**, so you know what
  to export instead. A file that fails to open is reported as damaged, which is different.

Pictures you uploaded before December 2026 were kept exactly as they were, and are still
served that way. Re-upload one if you want it processed.

**PDFs are left completely alone** and download as issued.

**Video:** paste a YouTube or Vimeo address instead of uploading a file.

**Replacing a file:** use Replace on the item's own page.

**You cannot replace a picture that is live on the website.** The system refuses, and
this is on purpose: swapping the file would change the public site the moment you pressed
Upload — no preview, no publishing step, no way back. To change a live picture:

1. Upload the new picture as its own item.
2. Open the record that uses the old one and choose the new picture.
3. Preview it, then publish that record.

That way you see the change before anyone else does. (A picture used only in drafts can be
replaced freely.)

**Removing:** only possible when nothing uses it. The page lists what does, so you can
change those first.

**Nobody can see a picture until a published page uses it.** Uploading it does not put it
on the internet, and neither does attaching it to a draft.

---

## The homepage — `/admin/pages/home`

The homepage is a list of sections. You can reorder them, hide any of them, and change how
each one looks.

**To reorder:** use the up and down arrows. The order saves as you go.
**To hide a section:** switch it off. It is still there, with its content, just not shown.
**To change a section:** open it. Each section offers only the controls that section
actually honours — there are no settings that do nothing.

Depending on the section, you may find:

| Group | Controls |
| --- | --- |
| Content | The section's heading, kicker and introduction |
| Layout | Alignment, content width, number of columns |
| Appearance | Background shade |
| Spacing | Compact, normal or generous |
| Responsive | Hide on phones, or hide on desktop |
| Data source | All records, featured only, or a hand-picked list; how many; what order |
| Visibility | On or off |

A few sections — the announcement bar, the hero, the consultation form, the header and the
footer — have no controls here because they have their own screens.

**Preview before publishing:** `/admin/pages/home/preview` shows the homepage built from
your drafts, in both languages, exactly as publishing would produce it. Only you can see
it.

**Publish the layout** when you are happy. Until the layout has ever been published, the
homepage uses the built-in arrangement — so the site is never broken by an unfinished
layout.

**Reset to defaults** puts the original arrangement back. It does not delete any content.

---

## Hero, navigation, closing call to action, footer

| Screen | Controls |
| --- | --- |
| `/admin/pages/hero` | The first thing a visitor reads: strapline, headline, description, and the two buttons |
| `/admin/pages/navigation` | The header, footer and legal menus. One level of nesting in the header |
| `/admin/pages/final-cta` | The closing invitation at the bottom of the homepage |
| `/admin/pages/footer` | Footer wording and social links |

Each of these has its own Save and Publish, the same way records do. Leave any of them
unpublished and the website uses its built-in wording — nothing goes blank.

A menu link whose destination no longer exists is simply left out of the menu rather than
shown as a dead link.

Your business name, address, phone number and email stay in **Settings**, not here, so
they are entered once.

---

## Buttons — `/admin/ctas`

Define a button once — its words, its style and where it goes — and reuse it. Change the
wording in one place and it changes everywhere.

A button's destination is chosen from what exists: a section of the homepage, a page,
one of your products, projects or case studies, a WhatsApp conversation, or an external
address. You cannot type a link that leads nowhere.

---

## Your business content

All of these work the same way: a list, an editor, Save as draft, Publish.

| Screen | For |
| --- | --- |
| `/admin/services` | What you offer. Shown on the homepage and at `/services` |
| `/admin/content/products` | Software, tools and reusable solutions you own |
| `/admin/content/projects` | Work you have actually completed |
| `/admin/content/case-studies` | The full account of a project, or independent research |
| `/admin/content/industries` | Sectors you work in |
| `/admin/content/technology` | Your tools, grouped |
| `/admin/content/why-us` | Reasons to choose you |
| `/admin/content/process` | The "How it works" steps on the homepage |
| `/admin/content/team` | People, for the About section |
| `/admin/content/capabilities` | The three pillars at the top of the homepage |
| `/admin/content/announcements` | The thin bar above the header |
| `/admin/testimonials` | What clients have said |
| `/admin/faqs` | Questions you are asked often |

**The "How it works" steps are now yours to edit.** They used to be built into the
website, so changing a word needed a developer. Your four existing steps are already
there, word for word in both languages, and they work like every other list: edit, add a
fifth, reorder with the display order, take one off the website, or switch the whole
section off from the homepage screen. Nothing changes on the live page until you publish.

### Three things the system will not let you get wrong

**A client's name is never published without permission.** On a project you can record
the client's name for your own reference, and a separate switch records that they have
given written permission to be named. With the switch off, the website shows the sector
instead and the name never leaves the panel.

**A result figure always carries how it was checked.** If you enter outcome numbers on a
case study, the page shows them together with your note on how they were verified. A
number with no explanation is not published as a fact.

**Nothing is sold on the website.** A product price is information only, and you choose
whether to show it at all. The button always opens a conversation.

### Featured, order, and how many

Most records have a **display order** and some have **featured**. A homepage section can
be told to show all published records, featured ones only, a list you pick by hand, or
everything in one category — plus how many, and in what order.

**You get exactly what you asked for.** If you choose featured only and have featured
nothing, the section shows **nothing** — it does not quietly fall back to showing
everything. An empty section is hidden from visitors entirely, so the homepage never has a
heading with a blank space under it, and the editor tells you why it is empty: nothing
featured, a category that matches no records, a hand-picked list whose records have been
deleted, or no published records at all. Fix the cause and the section comes back.

This is deliberate. A section silently showing records you did not choose is worse than an
empty one, because you would not know it was happening.

If you do want the fallback, each section has a setting for it, off by default. With it on,
a section that would be empty shows all published records instead — and the editor says it
has done so.

**"How many" and "what order" apply after your choice, not instead of it.** Asking for
three featured records when two are featured gives you two.

---

## Search engines

Every record has a **Search and sharing** group: the title and description that appear in
search results and when the page is shared, a sharing image, and a switch to keep the page
out of search engines.

Leave them empty and sensible values are used from the record itself. Turning on "keep out
of search engines" both marks the page and removes it from the sitemap, so the two never
disagree.

---

## Removing things

- **Archive** is the safe choice: off the website, out of the main list, kept, along with
  anything pointing at it.
- **Take off the website** returns a published record to draft. Nothing is lost.
- **Delete permanently** is permanent and asks you to type the word `delete`.

Deleting a record removes it from the website, the collection page and the sitemap at
once.

---

## The order to do things in

If you are starting from nothing:

1. Upload the pictures you will need, with descriptions.
2. Fill in **Settings** — business name, contact details.
3. Write the **hero**, then publish it.
4. Add your **services**, with their detail pages.
5. Add **products**, **projects**, then **case studies** for the best of them.
6. Add **industries**, **technology**, **why us** and **team**.
7. Open the **homepage builder**, arrange the sections, preview, publish.
8. Set up the **menus**, the **closing call to action** and the **footer**.

You can stop at any point. Anything you have not published yet is simply not on the
website, and the sections that have no content are left out rather than shown empty.
