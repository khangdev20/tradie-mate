# ADR-0018: Import the 12 website template packs as site-schema presets

## Metadata
- **Date created:** 2026-12-01
- **Status:** `STATUS: PENDING_HUMAN_APPROVAL` <!-- Valid values: PENDING_HUMAN_APPROVAL | APPROVED | REJECTED -->
- **Scope of impact:** `packages/site-schema` (additive), `tradie-mate-business/db` (template seed), `docs/design/site-templates/` (design reference only)
- **Related spec:** `docs/specs/2026-11-28-business-website-and-panel.md`, `docs/specs/2026-11-29-business-init.md` ("Templates from day one"). Builds on ADR-0006, ADR-0009, the Puck site editor ADR (2026-11-29), and ADR-0015 (scope freeze).

---

## 1. Context & Problem to Solve
- A design canvas now holds 12 website template packs (Harbour, Live Wire, Grain, Fresh Coat, Greenway, Summit, Cool Air, Grout & Co., Slab Co., Keyline, Spruce, Heritage Brick), each with a theme and default layouts for 8 page types, built from 27 shared section components. The canvas also exports `packs.json`, a Puck-Data-shaped manifest of every pack.
- The repo already has the target shape for templates: `templatePreset = { templateId, sections: layoutSection[], theme: SiteTheme }` in `packages/site-schema`, a `templates` table, and a seed that inserts three hero-only free templates (`clean`, `photo-first`, `local-services`).
- The packs do not fit that shape yet:
  1. `siteTheme` only carries `brandColor`, `buttonShape`, `logoKey`, `stickyCallBar` and a 6-value `trade` enum. The packs need a palette, fonts, type settings, radii and four "personality" tokens (density, heading scale, card style, alignment) to look different from each other.
  2. The packs use 13 section types that are not in `SECTION_TYPES` (steps, faq, linkGrid, about, offer, projects, paymentOptions, booking, quoteView, trackLive, thankYou, stickyCallBar, footer) and 8 page types, while `SiteDocument` v2 is a single page.
- ADR-0015 constrains the options: B1 caps shared packages at six, and §4 freezes new site-builder blocks outside the scope approved by ADR-0006/0009.

---

## 2. Proposed Options & Trade-offs

### Option A (Proposed): presets inside `site-schema`, in two phases
**Phase 1 — this ADR (no new package, no new block, no new table):**
- **Theme (additive, backward compatible).** Extend `siteTheme` with optional fields only, so every existing preset and draft still parses:
  - `palette` (bg, surface, card, ink, muted, line, onBrand, dark, onDark, mutedDark, lineDark, cardDark, ok, okDark, star)
  - `fonts` (`body`, `display`, `googleFontsHref` to be replaced by self-hosted files at build)
  - `type` (`displayWeight`, `displayCase`, `displayTracking`), `shape` (`cardRadius`, `chipRadius`, `radiusByShape`)
  - `personality` (`density` 0.8–1.3, `headScale` 1–1.25, `cardStyle` outline | filled | heavy | paper, `align` left | center)
  - extend the `trade` enum with `hvac`, `tiler`, `concreter`, `locksmith`, `cleaner`, `bricklayer`.
- **Presets as data in a separate folder.** `packages/site-schema/src/templates/` with one file per pack (`harbour.ts` …) and `index.ts` exporting `TEMPLATE_PRESETS` (+ name, trades, tier, previewImages). Each preset's `sections` is the **home** layout mapped onto the 14 existing `SECTION_TYPES` only; sections without an existing type are omitted for now and listed in a `pending` comment per file.
- **Seed.** `tradie-mate-business/db/src/seed/templates.ts` imports `TEMPLATE_PRESETS` instead of its inline hero presets. The three existing ids stay valid (see open question 1).
- **Design reference (already added, documentation only).** `docs/design/site-templates/` holds the exported canvas (`*.dc.html`, `canvas.json`, `packs.json`, `README.md`) so section components in `packages/site-sections` can be built against it, as `site-sections/src/index.tsx` already expects. It contains no runtime code and is not imported by any workspace; rejecting this ADR only means leaving it as reference or removing the folder.

**Phase 2 — separate ADR, needs ADR-0015 §5 scope approval (not approved by this ADR):**
- Add the 13 section types and the multi-page document (`SiteDocument` v3 with `pages: { home, service, suburb, contact, thanks, book }`; `quote` and `track` stay core-rendered private links).
- Port the 27 `.dc.html` components to React in `packages/site-sections` and register them in the Puck config.

- **Advantages:** stays inside B1 (no 7th package) and the §4 freeze (no new blocks); theme change is additive; presets are typed and validated by the same `templatePreset` schema the API and seed already use; template switching keeps working because content stays separate from layout.
- **Disadvantages / Trade-offs:** in Phase 1 the home layouts are partial (only existing block types) and inner pages exist only as design reference; the full look of each pack appears after Phase 2.
- **Risks & mitigations:**
  - *Theme field explosion:* group tokens under four objects and keep them optional; `themeOverrides` still only lets the tradie change brand colour, button shape and logo.
  - *Fonts from Google at runtime:* Phase 1 stores the href only as metadata; the Astro build self-hosts fonts (SEO/perf and Privacy Act).
  - *Sample copy leaking to production:* presets carry no copy, prices or photos — those live in `content` (site-schema v2 rule). Sample text stays in the design reference.

### Option B (Alternative considered): new package `packages/site-templates`
- **Reason for not choosing it:** breaks ADR-0015 B1 (package cap) for no technical gain; `site-schema` already owns `templatePreset`.

### Option C (Alternative considered): presets only as JSON inside the business seed
- **Reason for not choosing it:** untyped, and the panel's template picker and Puck previews could not import them without depending on the db package.

---

## 3. Pre-Decision Human Accessibility & UX Audit
Phase 1 adds data and types, not rendered UI. The checks below are the constraints the presets encode and that Phase 2 components must keep.

### 3.1. Semantics & Screen Reader
- One `h1` per page (Hero, or ThankYou / QuoteView on pages without a hero); every other section uses `h2`/`h3`.
- Sections render as `<section>`/`<header>`/`<footer>`/`<nav aria-label>`; breadcrumbs use `<nav aria-label="Breadcrumb">` with `aria-current="page"`.
- Star ratings carry `aria-label="5 out of 5 stars"`; decorative icons `aria-hidden="true"`; the tracking map is `role="img"` with a description.

### 3.2. Keyboard & Navigation
- All actions are real `<a href>`/`<button>`/`<input>`/`<label>`; FAQ uses native `<details>`/`<summary>`; booking chips are `<button aria-pressed>`.
- No custom shortcuts, no focus traps (no modals in the templates).

### 3.3. Visual, Cognitive & Motor
- **Contrast:** each pack's default brand colour was chosen so button text on brand meets 4.5:1 (light brands such as Slab Co. lime use dark `onBrand`). Packs whose accent would fail on dark bands (Greenway, Summit, Keyline) define an explicit lighter accent for those bands. Measured on the default themes (WCAG ratio):

  | Pack | Button text on brand | Ink on bg | Muted on bg | Muted on surface |
  |---|---|---|---|---|
  | Harbour | 5.33 | 14.89 | 6.92 | 6.43 |
  | Live Wire | 11.40 | 16.59 | 9.47 | 8.71 |
  | Grain | 5.97 | 12.06 | 6.23 | 5.57 |
  | Fresh Coat | 5.26 | 15.02 | 7.72 | 6.05 |
  | Greenway | 9.76 | 12.55 | 6.17 | 5.43 |
  | Summit | 5.18 | 16.05 | 8.09 | 7.34 |
  | Cool Air | 4.95 | 14.41 | 6.25 | 5.73 |
  | Grout & Co. | 6.00 | 18.06 | 7.35 | 6.62 |
  | Slab Co. | 14.62 | 15.28 | 8.19 | 7.04 |
  | Keyline | 6.11 | 17.48 | 7.53 | 6.69 |
  | Spruce | 6.73 | 14.67 | 6.90 | 6.18 |
  | Heritage Brick | 7.49 | 14.84 | 6.66 | 5.95 |

  A tradie's own brand colour (`themeOverrides.brandColor`) is not covered by this table; the editor must check it against `onBrand` and warn below 4.5:1.
- **Touch targets:** buttons 48–56px high, chips and form fields ≥44px, sticky mobile Call/Book bar 52px.
- **State not by colour alone:** badges pair colour with text ("Checked 12 Nov 2026"), full booking windows add "· full" and strike-through, quote status is a text label.
- **Reduced motion:** templates have no animation; Phase 2 must keep it that way or honour `prefers-reduced-motion`.

---

## 4. Verification Plan
- [ ] `npm run type-check -w @tradiemate/site-schema` and `npm run build -w @tradiemate/site-schema`.
- [ ] Every entry in `TEMPLATE_PRESETS` passes `templatePreset.parse` (a small script run with `node` after build; no new test framework).
- [ ] Existing drafts/presets without the new theme fields still parse (backward compatibility).
- [ ] `tradie-mate-business/db` type-checks with the new seed import; seeding twice is idempotent (`onConflictDoUpdate`).
- [x] Contrast table for the 12 default themes recorded in §3.3.
- [ ] Re-run the contrast check from the preset files after Phase 1, so the table matches the shipped data.

---

## Open questions for the approver
1. **Tiers:** keep `clean`, `photo-first`, `local-services` as the free ids (mapped to Harbour, Grain, Greenway) and add the other 9 as `paid`, or make all 12 free at launch?
2. **Trade tags:** the 6 new trades (HVAC, tiler, concreter, locksmith, cleaner, bricklayer) — add them to the `trade` enum now, or keep those packs tagged with an existing trade until the core app supports them?

---

## 5. Human Sign-off
- **Decision:** `PENDING_HUMAN_APPROVAL`
- **Approver:** `<Name / Handle>`
- **Date approved:** `<YYYY-MM-DD>`
- **Notes / Attached conditions:** `<None / Details of requested changes>`
