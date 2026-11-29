# ADR: Use Puck (@measured/puck) for the SiteEditor website builder

## Metadata
- **Date created:** 2026-11-29
- **Status:** `STATUS: APPROVED`
- **Scope of impact:** `tradie-mate-web`
- **Related spec:** N/A. Design source: `design/SiteEditor.dc.html` (+ `SiteTemplates`, `SitePublished`). Related: [the dashboard component set ADR](./2026-11-29-web-dashboard-component-library.md).

---

## 1. Context & Problem to solve
- `design/SiteEditor.dc.html` is a **drag-and-drop website builder** (page builder) for the tradie: a top bar with save/preview/publish, a left column listing blocks (`.bl`), a preview canvas where each block is selectable (`.pv` + a "selected" tag), a right panel for editing block properties (field, color swatch `.sw`, toggle `.tg2`, template chip `.tp`), and a block library (`.lib`). `SiteTemplates` picks a starting template (`.tpl`).
- The original artboard **uses no library** (plain HTML/CSS/SVG/JS via the Claude Design engine). Writing it ourselves would mean rebuilding the entire drag-and-drop, block selection, undo, and page-data serialization machinery — a lot of effort and easy to get wrong.
- The user proposed using **Puck (`@measured/puck`)** — an open-source visual editor for React.
- **Versions/constraints checked (2026-11-29):**
  - Latest Puck on npm: **`0.20.2`** (plus the canary branch `0.21.0`).
  - Web: **Next.js 16.3.4 + React 19.2.4 + Turbopack**.
  - The official discussion `puckeditor/puck#1568` states Puck is in a **"Stable Beta / Active Integration" state with Next.js 16 + Turbopack** (not "fully GA"). ⇒ a real build smoke-test is needed before committing.
  - Puck has a ready-made Next.js App Router recipe (`<Puck>` to edit, `<Render>` to display the saved page).

---

## 2. Proposed approach & Trade-offs

### Option A (Chosen): Puck as the drag-and-drop engine, components built from the existing `ds/` + `dash/` sets
- **Technical description:**
  - Install `@measured/puck@^0.20.2` into `tradie-mate-web`.
  - **Puck config:** declare the "blocks" for the tradie's website (Hero, About, Services/Price list, Gallery, Reviews, Contact/Book, Map…) — each block is a React component that **wraps the existing `ds/` components** (Button, Card, FeatureCard, Rating, SearchBar…), with the `--tm-*` design tokens. Puck only handles drag-and-drop + the field-editing form; the block appearance is still our design.
  - **Routes (App Router):**
    - `/(dash)/edit-site` (or following the dashboard route-group structure) renders `<Puck config data onPublish>` — the editing frame.
    - The public website page renders `<Render config data>` from the saved data.
  - **Editor chrome (shell)** — top bar, block list, right panel, preview — preferably using **Puck's override/slots components** to match the design look; where Puck doesn't allow enough customization, wrap it with `dash/` components (TopBar, panel). SiteTemplates = the template-picker screen → loads default `data` into Puck.
  - **Data:** the prototype saves temporarily (state/localStorage), **not wired to the API** (matching the "prototype UI" scope).
  - `'use client'` for the editor (Puck runs on the client). The `<Render>` page can be a server component.
- **Advantages:** no need to write the drag-and-drop/undo/serialize engine ourselves; fast; keeps 100% of the design because the blocks are our components; Puck is open-source (MIT), self-hosted, no vendor lock-in.
- **Disadvantages / Trade-offs:** adds one fairly large dependency; Puck + Next 16/Turbopack is only at a stable-beta level → a build-failure risk; Puck's default shell look differs from the design and must be CSS-overridden to match.
- **Risks & mitigations:**
  - *Next 16/Turbopack build failure:* smoke-test `npm run build` right after installing + building one minimal block; if it breaks, try `0.21 canary` or run the editor route in a no-prerender mode.
  - *Puck shell diverges from the design:* use the `--tm-*` tokens + CSS overrides; if it can't match well enough, keep our `dash/` shell and only embed the Puck canvas.
  - *Security:* page data is user-entered → when wiring the API (out of scope) it must be sanitized before `<Render>`.

### Option B (considered): write the page builder ourselves with `dash/` components
- **Why not chosen:** we'd have to build drag-and-drop, block selection, undo, serialize ourselves — a lot of work, error-prone, and duplicating what Puck already does well. The user chose Puck.

### Option C (considered): a form-based editor (no drag-and-drop)
- **Why not chosen:** doesn't match the SiteEditor design (which is a visual drag-and-drop canvas).

---

## 3. Pre-Decision Human Accessibility & UX Audit
- **Semantics/Screen reader:** our editor shell (`dash/TopBar`, panel) uses standard `<header>`, `<nav>`, `<button>`, `<label>`; the Puck canvas is an `application`/`group` region with a label. The public `<Render>` page outputs semantic HTML from the blocks (each block sets the correct heading level itself: one `<h1>` for Hero, `<h2>` for sections).
- **Keyboard:** Puck supports keyboard operations for drag-and-drop/block selection; we test it in practice and add labels. The panel fields are a standard keyboard form; focus ring `--tm-cta`.
- **Visual/Motor:** colours/text follow `--tm-*` (reaching AA as in the dashboard ADR). Shell button touch targets ≥44 (block list `.bl` 48, icon button `.ib` hit raised to ≥44). The colour-picker swatch has a colour-name label + a selection border, not colour alone.
- **Reduced motion:** respect `prefers-reduced-motion` for all shell animation.
- *Note:* a11y inside Puck is partly decided by the library → we'll capture the Accessibility Tree to check, and record any limitations.

---

## 4. Test & Verification Plan
- [ ] `npm run type-check`, `npm run lint`, `npm run build` for `tradie-mate-web` **right after installing Puck** (smoke-test Next 16 + Turbopack).
- [ ] Build the minimum: 1 Puck config + 2–3 blocks (Hero, Services, Contact) wrapping `ds/` components; the `/edit-site` page (editor) + 1 demo `<Render>` page.
- [ ] The catalog/demo page builds; the editor route runs on the client without breaking prerender.
- [ ] *(If Playwright MCP + localhost allowed)* open the editor, `browser_snapshot` to check roles/labels/heading.
- [ ] Manual keyboard testing for drag-and-drop/block selection (note it if not done).

### Follow-up (outside this ADR's scope)
- Wire saving/loading page data via the API; sanitize user content.
- Build the full block set matching every website section in the design; map SiteTemplates → default data; SitePublished → `<Render>` + a real publish button.

---

## 5. Human Sign-off
- **Decision:** `APPROVED`
- **Reviewer:** Khang Vo (repo owner)
- **Date approved:** 2026-11-29
- **Notes / Attached conditions:** Option A approved in chat ("Approve the ADR, install Puck and build the editor, go with Option A"). Scope: install `@measured/puck`, build a Puck config + a few blocks wrapping `ds/`, the `/edit-site` route (`<Puck>`) + 1 demo `<Render>` page, prototype (not yet wired to the API).
