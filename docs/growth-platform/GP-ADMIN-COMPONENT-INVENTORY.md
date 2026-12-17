# GP — Admin Component Inventory

**Purpose:** what exists, where it lives, what it does, and what it deliberately does not do.
**Status:** implemented in GP-03.

Server components have no client bundle. Client components are marked.

---

## 1. Shell

| Component | File | Client | Notes |
|---|---|---|---|
| `AppShell` | `admin/AppShell.tsx` | ● | Composes sidebar + top bar. Remembers the collapsed state. Escape closes the mobile drawer. |
| `Sidebar` | `admin/Sidebar.tsx` | ● | Eight expandable groups, collapsible rail, mobile drawer with scrim. Three link states: ready, preview, planned. |
| `TopBar` | `admin/TopBar.tsx` | ● | Breadcrumb, collapse toggle, mobile menu, live-site link, theme switch, account menu with sign out. |
| `nav.ts` | `admin/nav.ts` | — | The navigation tree, `breadcrumbFor()` and `activeGroupId()`. Breadcrumbs are derived from the tree, so they cannot name a page the navigation does not have. |
| `preferences.ts` | `admin/preferences.ts` | ● | `useStoredFlag`, `useStoredList`, `useDarkTheme`, over `useSyncExternalStore`. Interface state only — never content, never anything about a customer. |
| `icons.tsx` | `admin/icons.tsx` | — | 24 inline SVG icons. No icon dependency added. |

---

## 2. Surfaces and page structure

| Component | File | Purpose |
|---|---|---|
| `PageHeader` | `kit/surfaces.tsx` | Title, description, meta chips, action buttons. |
| `Panel` | `kit/surfaces.tsx` | The standard card. `padded` for prose, unpadded for tables. |
| `PanelHeader` | `kit/surfaces.tsx` | Title, description and actions inside a panel. |
| `SplitLayout` | `kit/surfaces.tsx` | Main column plus a sticky aside. |
| `LinkButton` | `kit/surfaces.tsx` | A link styled as a primary or secondary button. |

---

## 3. Status

| Component | File | Purpose |
|---|---|---|
| `Pill` | `kit/status.tsx` | One chip, six tones. Tones live in CSS so a tone cannot be invented inline. |
| `StatusPill` | `kit/status.tsx` | Inquiry status → tone. |
| `VisibilityPill` | `kit/status.tsx` | Shown on the website, or not. |
| `PublishPill` | `kit/status.tsx` | Draft or published, for the GP-02B record types. |

---

## 4. Data display

| Component | File | Client | Purpose |
|---|---|---|---|
| `DataTable` | `kit/DataTable.tsx` | ● | Search, sort, optional columns with remembered visibility, paging, row actions, loading and empty states, and a stacked-card layout below `md`. |
| `RowActions` | `kit/RowActions.tsx` | ● | Per-row menu. Arrow keys, Home/End, Escape, focus restore. Destructive items last, behind a separator. |
| `MetricCard` | `kit/MetricCard.tsx` | — | A dashboard figure. `value={null}` renders "Not tracked" with the reason, never a zero. |
| `ServicesTable` | `tables/ServicesTable.tsx` | ● | Column definitions for services. |
| `TestimonialsTable` | `tables/TestimonialsTable.tsx` | ● | Column definitions for testimonials. |
| `FaqsTable` | `tables/FaqsTable.tsx` | ● | Column definitions for FAQs. |

Column definitions live beside each table because a cell renderer is a function and
functions cannot cross the server/client boundary. The pages send plain rows.

**No bulk selection and no bulk delete.** The brief rules out unsafe bulk deletion, and
no screen currently has a bulk operation that would be safe to offer.

---

## 5. List controls (URL-driven, server components)

| Component | File | Purpose |
|---|---|---|
| `SearchField` | `kit/controls.tsx` | Submits to the page; carries other parameters through hidden inputs. |
| `FilterBar` | `kit/controls.tsx` | Filter chips as links, each with a count, so each view has its own URL. |
| `Pagination` | `kit/controls.tsx` | Previous/next with a range summary. Renders nothing for one page. |
| `Tabs` | `kit/Tabs.tsx` | In-page tabs as links, so a tab is linkable and the back button works. |

These are for lists that filter in SQL. `DataTable`'s own search and paging are for
lists sent to the browser whole; the two are not combined on one screen.

---

## 6. Forms

| Component | File | Purpose |
|---|---|---|
| `FormSection` | `kit/form.tsx` | A titled, described group of fields. |
| `FormGrid` | `kit/form.tsx` | One-, two- or three-column field layout. |
| `Field` | `kit/form.tsx` | Label, required marker, hint, error. |
| `fieldProps()` | `kit/form.tsx` | The `aria-invalid` / `aria-describedby` wiring for a control. |
| `BilingualField` | `kit/form.tsx` | Bangla and English side by side — not behind tabs, because the two have to be compared. |
| `Toggle` | `kit/form.tsx` | Checkbox with a label and its own explanation. |
| `LangNote` | `kit/form.tsx` | The standing note about one-language fallback. |
| `FormActions` | `kit/form.tsx` | One sticky action bar per form. |
| `DeleteButton` | `admin/DeleteButton.tsx` | ● Opens a `ConfirmDialog` instead of `window.confirm`. Submits via `requestSubmit()`, so the form's action and validation both still run. |

Forms stay uncontrolled and post to the existing server actions. The redesign changed
the markup around the inputs, not the submission contract, validation or UTM handling.

---

## 7. Feedback

| Component | File | Client | Purpose |
|---|---|---|---|
| `EmptyState` | `kit/feedback.tsx` | — | Nothing here yet, with the next action. |
| `LoadingState` | `kit/feedback.tsx` | — | Skeleton rows in a polite live region. Static, not shimmering. |
| `ErrorState` | `kit/feedback.tsx` | — | A short, non-technical message. Never a raw database or stack message. |
| `Unavailable` | `kit/feedback.tsx` | — | "Not tracked", with the reason. |
| `InlineMessage` | `kit/feedback.tsx` | — | A banner that stays put. Four tones. |
| `ToastProvider` / `useToast` | `kit/Toast.tsx` | ● | Transient confirmations. Auto-dismiss plus a manual dismiss. |
| `Flash` | `admin/Flash.tsx` | — | Post-redirect confirmation from a server action. |

---

## 8. Overlays

| Component | File | Client | Purpose |
|---|---|---|---|
| `Dialog` | `kit/Dialog.tsx` | ● | Focus enters, is trapped, Escape closes, focus returns, background scroll locked. |
| `ConfirmDialog` | `kit/Dialog.tsx` | ● | Optional type-to-confirm. Unmounts when closed, so the box is always empty on open. |

---

## 9. Pickers

| Component | File | Client | Purpose |
|---|---|---|---|
| `DestinationPicker` | `kit/DestinationPicker.tsx` | ● | The only way a CTA gets a link. |
| `MediaPicker` | `kit/MediaPicker.tsx` | ● | Image reference plus alternative text, with validation and a preview. |
| `destinations.ts` | `lib/content/destinations.ts` | — | The destination model, validation and href resolution. |

### DestinationPicker rules

Kinds offered: no link, consultation form, homepage section, website page, service,
WhatsApp, external website.

- **A destination that does not exist cannot be chosen.** Product, project, case-study
  and insight detail routes are specified in GP-02B but not built, so `DETAIL_ROUTES`
  marks them unavailable and the picker explains why instead of listing them. One flag
  per entity flips when GP-04 builds the route.
- **External links must be `https:`, `mailto:` or `tel:`.** `javascript:`, `data:`,
  `vbscript:`, `file:`, protocol-relative `//host` and malformed strings are rejected
  at entry. `http:` is rejected too, pointing at the https form.
- **An invalid destination resolves to `null`**, and a CTA with a null href renders as
  plain text — never as a dead link.
- Internal paths are resolved per language: Bangla at the root, English under `/en`.

24 unit tests in `tests/unit/gp03-destinations.test.ts` cover these rules directly.

### MediaPicker scope

This is the **interface** a media library will plug into, not a library. There is no
upload control: the only upload path in the codebase is the private inquiry attachment,
which is admin-download-only, and the brief rules out enabling public file uploads.
It accepts a path under the site or an https address, validates it, previews it and
warns when the alternative text is missing. `onBrowse` is the seam for a future library.

---

## 10. Screens

| Screen | Status |
|---|---|
| Login | Rebuilt on the admin surface. |
| Dashboard | Rebuilt. Real database figures only; four named unmeasured metrics. |
| Project requests — list | Rebuilt. SQL filter/search/paging kept; chips now carry counts; cards below `md`. |
| Project requests — detail | Rebuilt into grouped panels with a sticky status-and-notes column. |
| Services — list and editor | Rebuilt on `DataTable` and the form system. |
| Testimonials — list and editor | Rebuilt. |
| FAQs — list and editor | Rebuilt. |
| Settings | Rebuilt into form sections with the password change separated. |

### Development-only previews

| Screen | Route | Purpose |
|---|---|---|
| Component library | `/admin/dev/components` | Every component in each state. |
| Homepage section manager | `/admin/dev/section-manager` | Which of the 19 sections are live, and why. Read-only. |

Both return 404 in production, verified signed-in by
`tests/e2e/gp03-dev-containment.spec.ts`, and their navigation entries are filtered out
of a production build. The section manager reads the live registry and saves nothing —
there is no section configuration table yet, so a working toggle would either lie or
need a schema change.

---

## 11. Removed

| File | Replaced by |
|---|---|
| `admin/Shell.tsx` | `AppShell` + `Sidebar` + `TopBar` |
| `admin/NavLink.tsx` | `Sidebar` |
| `admin/ui.tsx` | `kit/surfaces.tsx`, `kit/status.tsx`, `kit/feedback.tsx`, `kit/form.tsx` |

No functionality was removed with them; every capability they provided has a
replacement above.

---

## 12. Added in GP-07

| Component | File | Notes |
| --- | --- | --- |
| `RangeBar` | `src/components/admin/kit/RangeBar.tsx` | Date-range control for the report screens. Server component driven by `from`/`to` search params; presets plus explicit dates; the range is clamped to 400 days and interpreted on Asia/Dhaka boundaries. |
| `ReportTable` | `src/components/admin/kit/ReportTable.tsx` | Typed table for report rows: `ReportColumn<T> = {key, header, align?, customer?, cell}`. `customer: true` marks a column that would carry personal data; the report screens do not use it, which is why no report shows a name or an address. Carries its own caption, empty state and footer. |
| `Communication` | `src/components/admin/crm/Communication.tsx` | The compose → preview → send panel on a lead, plus that lead's communication history. Wrapped in a plain `<div id="communication">` because `Panel` takes no `id`. |

`MetricCard` was **not** replaced. GP-07 reuses it with its existing `compare` and
`unavailableReason` props — `unavailableReason` is what renders the em dash and its explanation
when a denominator is zero, so the honesty rule is enforced by the component, not by each page.

No new design system, no new token set and no new table primitive were introduced. Every GP-07
screen is built from the components above this section.
