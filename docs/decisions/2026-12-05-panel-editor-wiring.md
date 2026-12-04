# ADR-0043: Wire the Business Panel editor to the sites API, starting with what can be published

## Metadata
- **Date created:** 2026-12-05
- **Status:** `STATUS: APPROVED`
- **Scope of impact:** design only. Later build: `tradie-mate-business/panel`, `tradie-mate-business/api`, `packages/contracts`
- **Related spec:** [`docs/specs/2026-12-05-panel-editor-wiring.md`](../specs/2026-12-05-panel-editor-wiring.md)
- **Related decisions:** [ADR-0019 template packs](2026-12-01-puck-editor-template-packs.md), [Puck editor](2026-11-29-site-editor-puck.md), [ADR-0039 Panel wiring](2026-12-04-panel-ui-api-wiring.md), [ADR-0015 scope freeze](2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md)

---

## 1. Context & Problem to Solve

The editor holds multi-page Puck data and saves it in the browser. The API stores a one-page `SiteDocument` v2, and the published site renders only its hero. Saving the editor's data to the API as it stands would drop it silently.

## 2. Proposed Options & Trade-offs

### Option A (Proposed): a v2 "site details" editor with safe draft, publish and versions
- **Technical description:** form plus hero preview using the shared renderer; autosave with required `If-Match`; publish and rollback with `Idempotency-Key`; conflict stops saving and offers a confirmed reload; the block canvas remains a labelled sample.
- **Advantages:** small; truthful preview; the draft, publish, version and conflict machinery carries over to a later v3 editor.
- **Disadvantages / Trade-offs:** much less than the design boards; no photos, prices or block editing yet.
- **Risks & mitigations:** users expect the canvas — label it and say what is coming. Phase 2 build changes in flight — verify publish against the committed worker before building.

### Option B (Alternative considered): finish document v3 and all 27 blocks first
- **Reason for not choosing it:** several large pieces of work ahead of the launch priorities in ADR-0015 B8. It stays the next step, already directed by ADR-0019.

### Option C (Alternative considered): store raw Puck data without a matching renderer
- **Reason for not choosing it:** the published site would not match what the user saw.

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader
- One `h1`; labelled fields with hints linked by `aria-describedby`; the preview is a labelled region.
- Save status in `aria-live="polite"`; conflict and build failure use `role="alert"`.
- Versions are a table with a named restore button per row ("Restore version 3").

### 3.2. Keyboard & Navigation
- Natural tab order: fields, preview link, save, publish, versions. Visible `:focus-visible`.
- Publish, restore and reload dialogs trap focus, close on Escape and return focus.
- No custom shortcuts.

### 3.3. Visual, Cognitive & Motor
- 4.5:1 text contrast; warn when the chosen brand colour fails it against button text.
- Targets at least 44×44px. Errors in plain words next to the field.
- Leaving with unsaved text asks for confirmation. No animation beyond what respects reduced motion.

## 4. Verification Plan
- [ ] Tests in spec section 5; type-check, lint, build.
- [ ] Keyboard and screen reader pass; Playwright `browser_snapshot` of the editor.

## 5. Human Sign-off
- **Decision:** `APPROVED`
- **Approver:** Khang Vo
- **Date approved:** 2026-12-05
- **Notes / Attached conditions:** **Approved as DESIGN ONLY. Do not build the Editor in this round.** Answers to spec section 6, as given by the approver:

1. Approved: Option A as the MVP, with the block canvas kept only as a labelled preview.
2. Publish and rollback stay as they are today (owner and manager). No change.
3. The Editor is built after ADR-0042 Phases B to D. Not in this round.

Technical debt on `/v1/sites/:id/assets` is recorded in [ADR-0042](2026-12-05-panel-api-gaps-v2.md). Do not extend those routes.
