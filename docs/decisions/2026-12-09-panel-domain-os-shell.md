# ADR-0048: Move the panel Domain screen to the compact (OS) shell

## Metadata
- **Date created:** 2026-12-09
- **Status:** `STATUS: APPROVED`
- **Scope of impact:** `packages/ui` (route list in `dash/nav.ts`), `tradie-mate-business/panel` (`dashboard/domain`). No API, data, auth or route changes.
- **Related spec:** [`docs/specs/2026-11-28-business-website-and-panel.md`](../specs/2026-11-28-business-website-and-panel.md)
- **Related decisions:** [ADR-0033](2026-12-02-panel-os-design-board-sync.md) (this ADR changes its Domain classification only)

---

## 1. Context & Problem to Solve

Domain looks different from the other screens in the sidebar. Opening it swaps the whole shell: 248px sidebar with 44px rows, header account menu and a large page title, instead of the 224px sidebar and 52px toolbar used elsewhere.

This is what ADR-0033 asked for. It grouped Domain with the builder screens because `docs/design/SiteDomain.dc.html` was not redrawn in the compact style. In use, Domain is a top-level sidebar item next to Traffic, so the switch reads as a defect.

---

## 2. Proposed Options & Trade-offs

### Option A (Proposed): Treat Domain as a control-panel screen
- Add `/dashboard/domain` to `OS_ROUTES` in `packages/ui/src/dash/nav.ts`. The existing `.tm-os` styles then compact buttons, inputs and cards.
- In `DomainSetup.tsx`, apply the ADR-0033 compression table to what the shared styles do not cover: drop the extra card padding and top margins, use 13px body and warning text, compact the step list, and replace the torn-paper "Domain live" panel with a plain status block.
- The flow, copy, confirm dialogs and API calls stay the same.
- **Advantages:** Matches the other screens; small change; no new components.
- **Disadvantages / Trade-offs:** Domain no longer matches its own design board. The header account menu disappears on this screen, as on other compact screens (sign out is in Settings).

### Option B (Alternative considered): Keep the comfortable shell and restyle only the content
- **Reason for not choosing it:** The sidebar and title bar are the main difference and would remain.

### Option C (Alternative considered): Also move Templates, Store, Preview, Buy and Published
- **Reason for not choosing it:** Not requested. These are builder screens reached from "Edit site"; they can follow in a separate decision.

---

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader
- One `h1`, now in the toolbar; card titles stay `h2`. Removing the torn panel also removes a second heading that repeats the hostname.
- The step list stays an `ol` with its label, `aria-current="step"` and the hidden "complete" text.
- Errors keep `role="alert"`; the domain status keeps its dot plus text.

### 3.2. Keyboard & Navigation
- Tab order is unchanged. Focus rings, the confirm dialog's focus behaviour and Escape are unchanged.
- No new shortcuts.

### 3.3. Visual, Cognitive & Motor
- Uses existing tokens that ADR-0033 checked for WCAG AA.
- Compact controls apply to fine pointers only; `os.css` keeps targets at 44px or more on touch and narrow widths.
- No new motion. State is never shown by colour alone.
- **Found during verification:** `os.css` left small and toolbar buttons at 24–28px on phones because their selectors outranked the touch rule. The touch rule now matches them, which also fixes the other compact screens (the 44px intent of ADR-0033).

---

## 4. Verification Plan
- [x] `packages/ui`: build and type-check.
- [x] Panel: type-check, lint (0 errors, 2 warnings), tests (110 passed, 2 new in `domain.test.tsx`), build.
- [x] Web: type-check, lint, build (shares `packages/ui`).
- [x] Playwright accessibility tree (`ariaSnapshot`) and screenshots: empty, error and live states at 1440px; error state at 390px (no page overflow, no control under 44px). Error and live states used mocked domain responses.
- [ ] Manual keyboard and screen reader pass: not done.

---

## 5. Human Sign-off
- **Decision:** `APPROVED`, Option A
- **Approver:** Khang Vo
- **Date approved:** 2026-12-09
- **Notes / Attached conditions:** Approved in chat. Domain only; Templates and Published are unchanged.
