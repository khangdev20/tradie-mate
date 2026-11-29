# ADR: UI component set for the website following the Claude Design

## Metadata
- **Date created:** 2026-11-28
- **Status:** `STATUS: APPROVED`
- **Scope of impact:** `tradie-mate-web` (plus `design/design-rules.json`)
- **Related spec:** N/A. Design source: the Claude Design canvas "TradieMate — App & Website Screens" (build 1795784406-c850), comprising 12 website artboards: Landing, Join, Find, ProfileWeb, Offer, Book, CustomerPay, Welcome, Guide, Track, Home, Profile. Related: [the mobile component set ADR](./2026-11-28-mobile-ui-component-library.md).

---

## 1. Context & Problem to solve
- Web currently follows `docs/web_design_system_v2_spec.md` (Design System v2, commit `c6dc4cc`): filled badges (`.b-ok`…), white cards with a drop shadow (`--shadow-card`), card-style list rows, filled MaterialCommunityIcons icons, buttons with a 10px radius and 44px height.
- The new website design takes a different direction:
  - **Background:** a `#FAFAF8` canvas with a 44px "ruled paper" grid; sections alternate between `#F1EFE8` and a forest-green band `#1F3D2B`.
  - **Cards:** flat, no border, no shadow, 24px radius (marketing) or 16px radius (panel).
  - **Buttons:** 56px tall, 16px radius; buttons inside forms and nav are 44px tall, 12px radius.
  - **Status:** a 7px dot plus text, replacing the filled badge.
  - **Icons:** SVG at 1.75 stroke, the same set as the app.
  - **Type:** H1 64px, H2 40px, H3 20px, lead paragraph 19px, body 15–16px.
- The user's request: **build only the UI components for the website, no features yet** (don't change existing pages, don't wire the API).

---

## 2. Proposed approach & Trade-offs
### Option A (Chosen): `src/components/ds/` in web + `--tm-*` tokens running alongside the v2 tokens
- **Technical description:**
  - **Tokens:** add a `--tm-*` block to `globals.css` taken from `design-rules.json` v2.2 (adding a `web` section) and bridge it to Tailwind v4 with new names that don't collide with v2, e.g. `bg-canvas`, `bg-fill`, `bg-fill-soft`, `border-hairline`, `text-muted`, `bg-forest`, `text-tm-h2`, `rounded-tm-card`. The v2 tokens and classes (`--bg-base`, `.btn-p`, `.badge`…) are **left unchanged** so existing pages don't change.
  - **Components:** React, using Tailwind utilities with the new tokens. Server Components by default; only components that need state or events are marked `'use client'` (SiteHeader with its mobile menu, ChipGroup, RadioList, FilterChip, Disclosure).
  - **Icons:** the same path set as `tradie-mate-app/src/components/ds/Icon.tsx`, rendering inline SVG via `currentColor`. The old MCI sprite stays for the v2 pages.
  - **Catalog page `/design`:** lists every component for UI review. This page returns `notFound()` in production and has `robots: noindex`.
  - Don't touch `packages/ui`: that package is written with inline styles per v2 and is used by 4 pages. It will be replaced gradually as each page is redone.
- **Advantages:** no existing page changes appearance; the new components match the design and can be assembled into pages right away.
- **Disadvantages / Trade-offs:** `globals.css` temporarily has two token sets (v2 and `--tm-*`) until the pages are migrated. The icon paths are duplicated between app and web, because the app (React Native) can't import a react-dom `.tsx` file.
- **Risks & mitigations:** using the wrong token set is mitigated by notes in `globals.css` and the `ds/index.ts` barrel. `docs/web_design_system_v2_spec.md` will become partly out of date; this ADR records that the new design supersedes v2 for the new components.

### Option B: Change the v2 tokens directly to the new values
- **Why not chosen:** changing `--bg-surface`, `--border-strong` and removing the shadow would break the current landing page along with the 4 pages `/marketplace`, `/p/[slug]`, `/track/[token]`, `/enterprise` before their layouts are redone.

### Option C: Put the web components into `packages/ui`
- **Why not chosen:** that package has no Tailwind. Doing so would require configuring a cross-package `@source`, while the mobile app still can't share them. Reconsider when a second page (e.g. an enterprise portal) needs the same components.

---

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader
- **Native HTML elements:**
  - `<button>` for actions, `<a>`/`next/link` for navigation (`ButtonLink`).
  - `<header>`, `<nav aria-label="Primary">`, `<footer>` and `<section aria-labelledby>`.
  - `<details>/<summary>` for FAQ, so it needs no JS and keyboard works out of the box.
  - `<fieldset>/<legend>` for chip groups and radio groups (using `role="radiogroup"` with `role="radio"` and `aria-checked`).
- **Headings:** `SectionHeader` takes `as="h2"|"h3"`. Each page has exactly one `h1` (the `Display` component). Cards use `h3`.
- **Labels:**
  - Every input has a `<label htmlFor>`. Errors are tied via `aria-describedby` together with `aria-invalid`.
  - `IconButton` requires an `aria-label` (enforced through TypeScript). Decorative icons have `aria-hidden`.
  - A rating reads as "4.8 out of 5, 47 reviews".
  - `ProgressSteps` uses an `<ol>`, with the current step marked `aria-current="step"`.
- **Status:** `StatusText` always has text. The selected tradie card in search results has `aria-current="true"`, not just a green bar.

### 3.2. Keyboard & Navigation
- **Focus:** a `:focus-visible` ring, 2px in `--tm-cta` with a 2px offset, on every interactive component. On the forest-green band, use a white ring.
- **SiteHeader mobile menu:** the button has `aria-expanded` and `aria-controls`. `Escape` closes the menu and returns focus to the button. No focus trap needed since the menu pushes content down rather than overlaying the page.
- **Skip link:** `SiteHeader` renders a "Skip to content" link pointing to `#main`.
- **Tab order:** follows the DOM. No positive `tabindex`.

### 3.3. Visual, Cognitive & Motor
- **Contrast (WCAG):**

  | Colour pair | Ratio |
  |---|---|
  | muted `#605E58` / fillSoft `#F1EFE8` | 5.63 |
  | subtle `#686660` / fillSoft | 4.99 |
  | cta `#2E6B45` / fillSoft (link) | 5.52 |
  | white / forest `#1F3D2B` | 11.93 |
  | `#CFE0D3` / forest (lead paragraph on the green band) | 8.67 |
  | `#C0DD97` / forest (icon) | 7.97 |

  The design uses `#8A8780` (the "(EXAMPLE)" text) but that colour only reaches 3.12 on `#F1EFE8`, which **fails**, so the components use `subtle` instead.
- **Touch targets:** the smallest button is 44px; chips, nav links and footer links are at least 44px tall (the design has footer links at 24px, which we raise to 44px).
- **Errors and states:** use an icon with text, not colour alone.
- **Reduced motion:** the FAQ chevron rotates via `transition`, and the dots travelling across the hero grid are a CSS animation. Both are turned off in `@media (prefers-reduced-motion: reduce)`.
- **Responsive:** the grid wraps automatically (`auto-fit, minmax`). Nav collapses into a menu below 768px. The pricing table and cards become a single column on phones.

---

## 4. Test & Verification Plan
- [x] `npm run type-check`, `npm run lint`, `npm run build` for `tradie-mate-web`.
- [x] Playwright MCP: open `/design`, capture `browser_snapshot` (Accessibility Tree) to check roles, labels and heading hierarchy; test the mobile menu at 390px.
- [ ] Manual testing with VoiceOver/NVDA (not done in this session).

### Follow-up (out of scope)
- Rebuild the landing page, `/marketplace` (Find), `/p/[slug]` (ProfileWeb), `/track/[token]` with the new components.
- Add the new pages: Join, Offer, Book, CustomerPay, Welcome, Guide, Home.
- After the migration: remove the v2 tokens and classes, the MCI sprite, `packages/ui`; mark `web_design_system_v2_spec.md` as superseded.

---

## 5. Human Sign-off
- **Decision:** `APPROVED`
- **Reviewer:** Khang Vo (repo owner)
- **Date approved:** 2026-11-28
- **Notes / Attached conditions:** The user requested in chat: "now on to the components for the website, no feature code", following on from having approved the same approach for mobile. Scope limited to UI components and the dev catalog page. The ADR records the approach; the user can review it and request changes.
