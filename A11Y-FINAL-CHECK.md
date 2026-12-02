# Final accessibility check — 2026-09-29

Follow-up to `A11Y-AUDIT.md` (2026-09-14). This pass ran the site live (Next dev
build, Chromium) and walked every page with the keyboard at desktop (1280px)
and mobile (390px), plus axe-core (WCAG 2.1 A/AA + best practice) on
`/`, `/data/covid-19`, `/data/flu`, `/data/rsv`, `/about`.

## Tab order (after fixes)

Every page follows the same order, which matches the visual order:

1. Skip to main content
2. Home · Data · About · Share (sticky nav)
3. Sidebar (desktop): Virus → Data type → Visits/Hospitalizations → Recent trends (home) → **Language** → section rail dots
4. Page content, top to bottom
5. Footer → Back to top → wraps to the skip link

On mobile the sidebar is replaced by an "Open filters and navigation" button
(tab stop 6); the language dropdown is inside that sheet. The sheet traps
focus, closes on Escape and returns focus to its button.

## Language dropdown

| Issue | Fix |
|---|---|
| No visible focus indicator (`.sidebar-lang-select` had `outline: none` and no focus style) | Added a `:focus-visible` ring in `TopBar.css` matching the other sidebar controls |
| Google's hidden `select.goog-te-combo` was an invisible, unlabeled tab stop after the footer on every page | `visibility: hidden` on `#google_translate_element` (`index.css`) + `aria-hidden` on the mount point (`app/layout.jsx`). Programmatic language switching still works |
| 8 of the 14 dropdown languages (Italiano, Kreyòl, ײִדיש, 한국어, Français, Polski, اردو, Português) did nothing; Google was only initialised with 6 | `includedLanguages` in `app/layout.jsx` now lists all 14 |
| The select was `disabled` until Google loaded when a non-English preference was stored. If Google was blocked, it dropped out of the tab order and users couldn't switch back | Removed `disabled` (uses `aria-busy`); the choice is cached and applied once the widget loads |

## Other fixes

- **Focus rings missing sitewide (Tailwind v4 regression).** In v4,
  `focus:outline-none` sets `--tw-outline-style: none`, and
  `focus-visible:outline-2` reads that variable. So every control using the
  pair showed no ring: chart toggles, stat rows, progress-rail dots, the
  mobile sheet close button, neighborhood search and virus filter buttons.
  Added `focus-visible:outline-solid` in the 10 affected files.
- **Nested `<main>`.** `DataPageLayout` rendered a second `<main>` inside
  AppShell's `#main-content`. Changed it to a `<div>`.
- **Stat rows (home "What's happening across the city").** Each row was a
  `role="button"` containing the "More X data" link: axe flagged
  nested-interactive (serious), and pressing Enter on the link also opened the
  modal. The row is still clickable with the mouse. The keyboard/screen-reader
  control is now a real `<button>` on the existing expand icon ("Enlarge
  COVID-19 chart"), and focus returns to it when the modal closes.
- **Progress rail.** The wrapper was `aria-hidden` but its dots were
  focusable (axe aria-hidden-focus, serious). It's now
  `<nav aria-label="Page sections">`. Dots get `aria-current`, Space no longer
  scrolls the page, and jumping moves focus to the target section.
- **Sidebar state.** Virus, data type and Visits/Hospitalizations buttons now
  have `aria-pressed`, and the Virus and Data type sets are labelled groups.
- **Recent trends badge.** "▲" was read as "black up-pointing triangle". It
  now reads ", increased 61%".
- **Mobile nav links had no accessible name.** Their text is `display:none`
  below `sm`, so screen readers heard just "link". Added `aria-label` (axe
  link-name, serious).
- **Heading order.** Home and data pages went from h1 straight to h3. Section
  titles in ContentContainer, StatGrid, NeighborhoodMap and
  LabCasesNeighborhoodMap are now `h2`. They look the same because
  classes set the size.

axe after fixes: 0 violations on all five pages (desktop and mobile).

## Follow-up changes (same day)

- **Mobile language picker moved to the top bar**, next to the Share/copy-link
  icon (globe + select, below the `sm` breakpoint). Mobile tab order is now
  Skip → Home → Data → About → **Language** → Share. The sidebar/sheet copy
  is hidden below `sm`, so only one picker shows at any width. Desktop is
  unchanged (sidebar).
- **Browser-language auto-detect** now covers all 14 languages
  (`app/layout.jsx`).
- **About page rail label.** The first dot now reads "Jump to Health
  Information" instead of "provider-info" (`navLabel` in
  `AboutPage.config.js`, read by `AboutPageLayout.jsx`).

## Still open

- **RTL.** Arabic, Urdu and Yiddish are translated but the page stays
  `dir="ltr"`, which is how Google Translate behaves.
- **Still recommended:** a real screen-reader pass (VoiceOver/NVDA) on a
  live deploy, especially with Google Translate active.
