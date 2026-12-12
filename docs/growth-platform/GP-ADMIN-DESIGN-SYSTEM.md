# GP — Admin Design System

**Purpose:** the rules the admin panel is built from, so a new screen looks and behaves like the ones already there.
**Scope:** `/admin` only. The public website keeps its own visual language; this document does not change it.
**Status:** implemented in GP-03.

---

## 1. Why the admin is not the website

The public site sells. It uses full-bleed gradient bands, an aurora wash, oversized
display type and pill-shaped buttons, and it is tuned so a first-time visitor feels
something. An administrator is not a visitor. They open the panel to answer a client,
change a price or find a request from three weeks ago, and they do it many times a day.

So the admin inherits the brand's **colour tokens and typeface** and nothing else:

| Borrowed from the shared token layer | Deliberately not used in the admin |
|---|---|
| `--rb-ink`, `--rb-heading`, `--rb-muted`, `--rb-surface`, `--rb-line` | Aurora and grid-line decorations |
| `--rb-accent`, `--rb-accent-strong` | Feature-band gradients (`band-*`) |
| The display and body typefaces | Pill buttons (`btn-primary`, `btn-outline`) |
| The light/dark theme switch and its `rb-theme` key | Oversized hero typography |

That choice is why dark mode needed no new palette: the admin's own tokens are a dozen
surface values, and every text colour is already theme-aware.

---

## 2. Tokens

Admin-specific values, defined for both themes in `src/app/globals.css`.

| Token | Light | Dark | Used for |
|---|---|---|---|
| `--rb-ad-shell` | `#0b1430` | `#070e24` | Sidebar and top bar |
| `--rb-ad-shell-2` | `#121d41` | `#101b3f` | Hovered sidebar row |
| `--rb-ad-shell-line` | `rgb(255 255 255 / .10)` | `rgb(255 255 255 / .09)` | Dividers inside the shell |
| `--rb-ad-shell-text` | `rgb(255 255 255 / .72)` | `rgb(255 255 255 / .66)` | Shell secondary text |
| `--rb-ad-shell-strong` | `#ffffff` | `#ffffff` | Shell primary text |
| `--rb-ad-canvas` | `#f4f6fc` | `#050b1e` | Working area behind cards |
| `--rb-ad-card` | `#ffffff` | `#0c1738` | Card and panel surface |
| `--rb-ad-line` | `#dfe5f2` | `#1d2a53` | Card borders, table rules |
| `--rb-ad-head` | `#f7f9fe` | `#101c40` | Table header |
| `--rb-ad-hover` | `#f4f7ff` | `#121f47` | Row hover |
| `--rb-ad-shadow` | 1px ambient | 1px ambient | Resting cards |
| `--rb-ad-shadow-pop` | 12px lift | 14px lift | Menus, dialogs, hovered metrics |

Two shared tokens are **overridden inside `.admin-root`** because the admin's surfaces
are lighter than the public site's and the shared values did not reach AA on them:

| Token | Public value | Admin light | Admin dark | Reason |
|---|---|---|---|---|
| `--rb-subtle` | `#6b76a0` | `#5f6991` | `#8792b5` (unchanged) | `#6b76a0` measures 4.11:1 on the admin canvas |
| `--rb-danger-text` | — | `#c4183c` | `#ff8098` | `#c4183c` measures 2.96:1 on the dark card |

The sidebar and top bar are **the same navy in both themes**. That is intentional: the
shell is chrome, it frames the content rather than competing with it, and keeping it
fixed means the eye does not have to re-learn the layout when the theme changes.

---

## 3. Layout

```
┌──────────┬───────────────────────────────────────────┐
│          │  top bar — breadcrumb · site · theme · me │
│ sidebar  ├───────────────────────────────────────────┤
│ 8 groups │  main                                     │
│          │    PageHeader   title · meta · actions    │
│          │    content      panels, tables, forms     │
└──────────┴───────────────────────────────────────────┘
```

- **Sidebar**, 16.5rem, collapsible to 4.25rem, a drawer below `lg`.
  Eight groups, each expandable, with the active group opened on load.
- **Top bar**, 3.5rem, sticky. Breadcrumb, a link to the live site, the theme switch
  and the account menu. No notification bell and no global search — neither has a
  feature behind it, and a control that does nothing is worse than no control.
- **Main**, capped at 82rem, padded 1rem → 2rem by width.

Breakpoints: `360` (phone), `768` (tablet — tables become cards), `1024` (sidebar
becomes static), `1280`+ (two-column dashboards and detail screens).

---

## 4. Density and type

The admin is denser than the public site because screens hold more.

| | Public | Admin |
|---|---|---|
| Body text | 1rem | 0.89–0.92rem |
| Page title | 2.5rem+ | 1.45rem |
| Section title | 1.75rem | 1rem |
| Control height | 3rem | 2.25rem |
| Table cell padding | — | 0.65rem × 0.9rem |
| Card radius | 1rem–1.5rem | 0.75rem |

Labels and table headers are 0.76–0.84rem, semibold, and table headers are uppercase
with letter-spacing — the one place small-caps earn their keep, because a column name
is read as a landmark rather than as prose.

---

## 5. Elevation

Three levels, no more:

1. **Flat** — the canvas.
2. **Resting** (`ad-card`) — 1px border plus a 1–2px ambient shadow. Every panel.
3. **Lifted** (`ad-pop`) — the same border with a 12–14px shadow. Only for things that
   float over the page: menus, dialogs, the column picker, toasts.

Hover does not raise a card. The only exception is a metric card that is also a link,
where the lift is the affordance that it can be clicked.

---

## 6. Colour meaning

Six tones, used by status chips and inline messages alike, so the same colour always
means the same thing.

| Tone | Meaning | Example |
|---|---|---|
| `neutral` | No state, or an off state | Hidden, Draft, Turned off |
| `info` | In progress, informational | In review |
| `success` | Done, or live on the website | Completed, Visible, Published |
| `warning` | Needs attention, nothing broken | Pending, hidden for want of content |
| `danger` | Rejected, failed, destructive | Validation error, Delete |
| `accent` | Brand emphasis, no state | — |

All twelve chip pairs were measured: lowest **5.96:1**, highest **8.88:1**.
See §9.

---

## 7. Interaction rules

- **One visible focus ring** for everything interactive: a 2px accent outline at 2px
  offset, applied once via `.admin-root :where(a, button, input, …):focus-visible`.
  A screen cannot opt out of it by forgetting.
- **Destructive actions are separated.** In a row menu they sit below a separator and
  are the last items. Deleting a service or an inquiry additionally requires typing
  `delete`; the confirm button stays disabled until it matches, so a reflexive Enter
  cannot destroy anything.
- **Dialogs manage focus.** Focus moves in on open, is trapped while open, Escape
  closes, and focus returns to the trigger. Background scroll is locked.
- **Confirmation after an action** is a toast; **something to act on** is an inline
  message that stays put. Toasts auto-dismiss after six seconds and can also be
  dismissed by hand, because auto-dismiss alone fails a slow reader.
- **Reduced motion is honoured** inside `.admin-root`: all transitions and animations
  collapse to 0.01ms under `prefers-reduced-motion: reduce`.
- **Nothing is offered that does not work.** Navigation entries for unbuilt features
  render as plain text with the batch that will deliver them, never as links.

---

## 8. Data display

- **One table primitive.** Search, sort, optional columns, row actions, paging.
- **Below `md` every table becomes a list of cards**, with the primary column as the
  title and the rest as label/value pairs. No admin screen needs a horizontal
  scrollbar on a phone.
- **Client-side or server-side, never both.** Lists small enough to send whole sort
  and search in the browser. The inquiry list filters in SQL through URL parameters,
  so a filtered view is linkable and survives a reload.
- **A figure the database cannot produce is shown as "Not tracked"**, with the reason
  on hover — never as a zero. A zero is a measurement; the dashboard must not claim
  one it does not have.

---

## 9. Accessibility, measured

Checked by `tests/e2e/gp03-admin-a11y.spec.ts` on every admin screen, both themes:

| Check | Result |
|---|---|
| Text contrast, WCAG 2.1 AA | 261 text nodes × 11 screens × 2 themes, **0 failures** |
| Login screen contrast | Passes in both themes |
| Visible focus indicator on every tab stop | Passes |
| Accessible name on every icon-only control | Passes |
| One `<main>` and one `<h1>` per screen | Passes |
| Every `<nav>` labelled | Passes |
| Dialog focus trap, Escape, focus restore, scroll lock | Passes |
| Type-to-confirm gating | Passes |
| Reduced motion applied | Passes |

**What is not claimed.** This is not a full axe or WCAG audit, and GP-03 does not
claim WCAG 2.1 AA conformance for the admin as a whole. It covers text contrast,
focus behaviour, landmark and heading structure, accessible names and motion — the
things this redesign introduced or could have broken. Colour-blind simulation, screen
reader testing with real assistive technology, and non-text contrast are not covered.

---

## 10. Using the system

1. Start from `PageHeader` + one or more `Panel`s.
2. For a list, use `DataTable` and define the columns in a client component beside it.
3. For a form, group fields into `FormSection`s and end with one `FormActions` bar.
4. For any CTA, use `DestinationPicker` — never a free-text URL field.
5. For a status, pick a tone from §6 rather than a colour.
6. If a metric cannot be computed from the database, pass `value={null}`.

`/admin/dev/components` renders every component in each of its states. It exists only
in a development build.
