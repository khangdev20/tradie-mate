# ADR-0019: Wire the 12 design template packs into the business Puck editor (Phase 2)

## Metadata
- **Date created:** 2026-12-01
- **Status:** `STATUS: APPROVED`
- **Scope of impact (delivered):** `tradie-mate-business/panel` (runtime pack data, 27 block components, pack-aware Puck config, editor page switcher, template picker, preview)
- **Scope of impact (follow-up, not in this change):** `packages/site-schema` (multi-page v3), `packages/site-sections` (shared components), `tradie-mate-business/sites` (multi-page Astro render), `tradie-mate-business/db` (seed from packs)
- **Related spec:** `docs/specs/2026-11-28-business-website-and-panel.md`; `docs/design/site-templates/` (`README.md`, `packs.json`, `*.dc.html`); [ADR-0006](2026-11-28-business-website-service-architecture.md), [ADR-0009](2026-11-29-business-init.md), [ADR-0015](2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md) §4/§5, [ADR-0018](2026-12-01-site-template-presets-import.md) (Phase 1, pending), [Puck editor ADR](2026-11-29-site-editor-puck.md)

---

## 1. Context & Problem to Solve
- The design canvas exported **12 template packs** (Harbour, Live Wire, Grain, Fresh Coat, Greenway, Summit, Cool Air, Grout & Co., Slab Co., Keyline, Spruce, Heritage Brick), each with a **theme** and default layouts for **8 page types** (home, service, suburb, contact, thanks, book, quote, track), built from **27 shared section components**.
- `docs/design/site-templates/packs.json` is already in **Puck Data shape**:
  ```json
  { "schemaVersion": 3, "noindex": ["thanks","quote","track"],
    "packs": [{ "id": "harbour", "theme": {...}, "recipe": {...}, "pages": {
      "home": { "root": {"props": {"pack": "Harbour"}},
                "content": [{ "type": "Hero", "props": { "id": "Hero-2", "variant": "split" } }, ...] } } }] }
  ```
  Copy, prices, reviews and tracking are intentionally **not** in the packs; they come from the profile/core app.
- Current repo state:
  - `packages/site-schema` v2 is **single-page** (`layout[]` + `content`), `siteTheme` only has brand colour/shape/sticky bar, `SECTION_TYPES` has 14 types.
  - `packages/site-sections` implements **only `Hero`** and renders static HTML for Astro.
  - `tradie-mate-business/panel` already has **Puck `0.20.2`** installed with a 4-block config (`Hero`, `Services`, `Reviews`, `Contact`), `/edit-site` (prototype, localStorage) and `/site-preview`.
  - The `templates` table + seed hold three hero-only presets.
- So the packs cannot load into the editor yet: 23 of 27 blocks do not exist, page data is multi-page, and the theme shape is too small.

### Why this needs a scope decision
ADR-0015 §4 **freezes new Puck blocks**; §5.4 requires a new ADR + human approval to **widen a frozen area**. This ADR requests that approval for the 27 blocks + multi-page document. It does **not** add a workspace/package/table/provider, so B1/B2/B3 are untouched.

## 2. Proposed Options & Trade-offs

### Option A (Proposed): Port the packs fully into the existing packages + Puck config
- **Data (`packages/site-schema`, additive):**
  - Extend `siteTheme` per ADR-0018 Phase 1: `palette`, `fonts`, `type`, `shape`, `personality`; extend `trade` enum with hvac/tiler/concreter/locksmith/cleaner/bricklayer.
  - Add `PageType = 'home'|'service'|'suburb'|'contact'|'thanks'|'book'|'quote'|'track'` and `SiteDocument` **v3**: `pages: Record<PageType, { layout: LayoutSection[] }>` (keep `content` shared across pages). v2 drafts migrate by placing the existing single layout under `home`.
  - Add `TEMPLATE_PACKS` (typed) generated 1:1 from `packs.json`, plus a `packToSiteDocument(pack, content)` helper. No pack sample copy leaks into `content`.
  - Add the 13 missing section types (steps, faq, linkGrid, about, offer, projects, paymentOptions, booking, quoteView, trackLive, thankYou, stickyCallBar, footer) to `SECTION_TYPES`.
- **Components (`packages/site-sections`, 27 files):** one React component per section type handling its variants/tones (from the `data-props` schemas in the `.dc.html` files), driven by CSS variables set by a `SiteThemeScope`. Export `sectionRegistry`, plain `sectionFieldSchema` metadata (no Puck import, so Astro stays Puck-free) and `site.css`.
- **Editor (`tradie-mate-business/panel`):**
  - `puck.config.tsx` registers all 27 components, converting `sectionFieldSchema` → Puck fields (text/textarea/select/array), with `defaultProps` from the pack.
  - `packToPuckData(pack, page)` loads a pack's page into `<Puck>`; a page switcher covers home/service/suburb/contact/thanks/book (quote/track read-only, `noindex`).
  - Template picker (`/dashboard/templates`) selects a pack → editor loads its home layout. Theme panel exposes brand colour + button shape only (per spec).
  - Prototype persistence stays `localStorage` (ADR "prototype, no API"); a `SiteDocument` v3 serializer is the seam for later API wiring.
- **Published site (`tradie-mate-business/sites`):** `renderSite` renders each page from the v3 document via the same components; Astro emits `home/index.html`, `service/index.html`, … and skips `noindex` pages from the sitemap.
- **Seed (`tradie-mate-business/db`):** `seedTemplates()` imports `TEMPLATE_PACKS` instead of inline hero presets.

- **Advantages:** the design packs become the real templates; editor preview and published site share one component set (spec requirement); no new package/table; additive and backward compatible.
- **Disadvantages / Trade-offs:** large surface (27 components × variants); multi-page is a schema bump; Puck canvas needs the pack theme applied via a wrapper.
- **Risks & mitigations:**
  - *Scope/size:* split delivery into 2A (data + multi-page + loader + existing Hero + editor shell) and 2B (remaining 26 components), each reviewable.
  - *Puck 0.20 + Next 16 stability:* already smoke-tested for 4 blocks; re-run `npm run build` after each block group.
  - *Sample data in presets:* packs carry layouts only; sample copy/reviews stay in the design reference.
  - *Contrast:* follow the ADR-0018 §3.3 measured table; editor warns when a custom brand colour fails 4.5:1.

### Option B (Alternative): a generic `PackSection` renderer that switches on `type`/`variant` from `packs.json`
- **Reason for not choosing it:** one giant switch component is harder to type, breaks per-section Puck fields, and diverges from the spec's shared component registry; still needs the same rendered markup.

### Option C (Alternative): keep only the 4 existing blocks and map the 12 packs onto them
- **Reason for not choosing it:** the packs would lose Product/offers/FAQ/booking/tracking etc.; the editor would not match the approved design, which is the user's explicit goal.

### Delivered in this change (Phase 2A)
- `tradie-mate-business/panel/src/components/site-editor/packs.json` — runtime copy of the canvas export; `packs.ts` types it and maps each pack theme to CSS variables.
- `src/components/site-editor/blocks.tsx` — all **27** section components (pure, no hooks/handlers, so they render in both the Puck client canvas and Puck's server `<Render>`), plus `SITE_BLOCKS` / `SITE_META`.
- `src/components/site-editor/puck.config.tsx` — `createPuckConfig(pack)` registers all 27 blocks with variant/tone fields; the pack theme is applied on the canvas root.
- `src/app/edit-site/Editor.tsx` — pack selector + 8-page tabs (private pages marked), loads `?pack=`, saves all pages to `localStorage` (prototype).
- `src/app/dashboard/templates/TemplatePicker.tsx` — lists the 12 packs (3 free, 9 paid), preview link, and "Continue" into the editor with `?pack=`.
- `src/app/site-preview/page.tsx` — server preview of any pack/page via the same config (`?pack=harbour&page=book`).

**Fidelity note:** section components are a first pass that honours variant/tone and the pack palette; a few layout-only props (`mark`, `serifNames`, `panelBg`, `inCard`) are accepted but not yet visually distinct. Shared extraction + multi-page persistence is the follow-up.

## 3. Pre-Decision Human Accessibility & UX Audit
- **Semantics:** one `<h1>` per page (Hero, or ThankYou/QuoteView); other sections `<h2>/<h3>`. `SiteHeader` = `<header>` + `<nav aria-label>`, `SiteFooter` = `<footer>`, sections = `<section aria-labelledby>`. Breadcrumbs = `<nav aria-label="Breadcrumb">` with `aria-current="page"`.
- **Editor shell:** template picker uses a real `<fieldset>/<legend>` + radio cards; page tabs are `<button role="tab" aria-selected>`; Puck canvas wrapped in a labelled region; focus ring on `--tm-cta`.
- **Keyboard:** all actions are `<a>/<button>/<input>/<label>`; FAQ uses native `<details>`; booking chips `<button aria-pressed>`; no focus traps (no modals in templates).
- **Contrast:** reuse the 12-pack measured table in ADR-0018 §3.3 (button text on brand ≥ 4.5:1, ink/muted on bg/surface pass). Custom brand colour is checked against `onBrand` with a visible warning below 4.5:1, not colour alone.
- **Targets:** buttons 48–56px, fields/chips ≥44px, sticky Call/Book bar 52px.
- **State:** full booking windows add “· full” + strike-through; quote status is a text label; star ratings `aria-label="5 out of 5 stars"`; decorative icons `aria-hidden`.
- **Reduced motion:** templates are static; any editor transition honours `prefers-reduced-motion`.

## 4. Verification Plan
- [x] `tradie-mate-business/panel`: `npm run type-check` passes.
- [x] `tradie-mate-business/panel`: `npx next build` passes (34 routes; `/site-preview` dynamic, `/edit-site` static).
- [x] Server render smoke test: `/site-preview?pack=harbour&page=home|quote|book`, plus `heritage-brick` contact and `spruce` service all return 200 and the expected section copy.
- [ ] `packages/site-schema` / `site-sections` / `sites` / `db`: part of the follow-up (multi-page v3 + shared extraction).
- [ ] Manual keyboard pass on the editor pack select + page tabs; Puck canvas keyboard testing.
- [ ] *(If Playwright available)* `browser_snapshot` the editor and one rendered page for roles/headings/labels.

## 5. Decisions taken (defaults)
1. **Tiers:** 3 free packs (`harbour`, `grain`, `greenway`) + 9 paid at A$9. Encoded in `FREE_PACK_IDS`.
2. **Trades:** pack `trade` labels come from the canvas as-is for display; extending the core `trade` enum stays with the follow-up schema change.
3. **Persistence:** prototype `localStorage` (per `orgId` + pack), matching the Puck editor ADR's no-API scope.

## 6. Human Sign-off
- **Decision:** `APPROVED`
- **Approver:** User (chat, 2026-12-01)
- **Date approved:** 2026-12-01
- **Notes / Attached conditions:** User asked to make the design site packs usable with the Puck editor ("puck editor chứ", "tiếp tục nhé"). Approved for the editor-first slice; shared `site-sections` extraction, multi-page `SiteDocument` v3, DB seed and API persistence remain follow-up work.
