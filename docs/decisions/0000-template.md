# ADR-XXXX: <Short, clear decision title>

## Metadata
- **Date created:** YYYY-MM-DD
- **Status:** `STATUS: PENDING_HUMAN_APPROVAL` <!-- Valid values: PENDING_HUMAN_APPROVAL | APPROVED | REJECTED -->
- **Scope of impact:** `<tradie-mate-web | tradie-mate-app | tradie-mate-api | packages/ui | packages/domain>`
- **Related spec:** `docs/specs/<spec-file-if-any>.md` (or `N/A`)

---

## 1. Context & Problem to Solve
- Describe the current context, the business requirement, or the technical/UI/UX problem that has arisen.
- Existing constraints (compliance with `docs/web_design_system_v2_spec.md`, the Fastify/Drizzle API architecture, the React Native mobile app, performance, security, etc.).

---

## 2. Proposed Options & Trade-offs
### Option A (Proposed): <Option name>
- **Technical description:** Component architecture, state, API contract, DB schema, or the planned interaction flow.
- **Advantages:**
- **Disadvantages / Trade-offs:**
- **Risks & mitigations:**

### Option B (Alternative considered): <Option name>
- **Reason for not choosing it:**

---

## 3. Pre-Decision Human Accessibility & UX Audit
> **Mandatory** to complete in full for any change that has a user interface or user interaction (`tradie-mate-web`, `tradie-mate-app`, `packages/ui`).
> If the change is purely backend/infrastructure and does not touch the user interface, state `N/A — Backend/Infra only` along with the reason.

### 3.1. Semantics & Screen Reader
- **HTML tag structure / ARIA roles** (or React Native `accessibilityRole`, `accessibilityLabel`, `accessibilityState`, `accessibilityHint`):
  - Use semantic elements (`<header>`, `<main>`, `<nav>`, `<button>`, `<section>`, `<label>`) instead of clickable `<div>`/`<span>`.
- **Heading order:** Ensure a sequential hierarchy (`h1` -> `h2` -> `h3`) without skipping levels.
- **Descriptive labels for assistive technology:** Every input, icon button, dynamic state (`aria-live="polite" | "assertive"`), and toast/loading notification has a clear label for VoiceOver, TalkBack, and NVDA.

### 3.2. Keyboard & Navigation
- **Tab focus order:** The focus sequence follows the natural reading/interaction flow; display a clear focus indicator (`:focus-visible`).
- **Focus Trap & Overlay handling:** A Modal/Dialog/Drawer/Dropdown must keep focus inside while open (focus trap), support closing with the `Escape` key, and return focus to the triggering button when closed.
- **Keyboard Shortcuts:** List the keyboard shortcuts (if any) and ensure they do not conflict with browser / screen reader shortcuts.

### 3.3. Visual, Cognitive & Motor
- **Color contrast (WCAG AA):** Meet at least `4.5:1` for normal text and `3:1` for large text / UI components (prefer the WCAG AA standard tokens from `docs/web_design_system_v2_spec.md` / `packages/ui/src/tokens.ts`).
- **Touch Target size:** At least `44x44px` for every interactive element (prefer `48x48px` for field use / gloved operation per Design System v2).
- **Clear error messages & states:** Do not convey an error or state through color alone — always combine it with specific descriptive text, an icon, or a status label.
- **Reduced motion support:** Respect `@media (prefers-reduced-motion: reduce)` on Web and Accessibility Reduce Motion on Mobile (disable/reduce unnecessary animation).

---

## 4. Verification Plan
- [ ] Type-check / Lint / Unit & Integration Tests for the affected workspaces.
- [ ] Manually test keyboard navigation & screen reader / touch targets.
- [ ] *(If it touches `tradie-mate-web` and Playwright MCP is available)* Capture the Accessibility Tree with the `browser_snapshot` tool to verify the actual ARIA structure before completion.

---

## 5. Human Sign-off
- **Decision:** `PENDING_HUMAN_APPROVAL`
- **Approver:** `<Name / Handle>`
- **Date approved:** `<YYYY-MM-DD>`
- **Notes / Attached conditions:** `<None / Details of requested changes>`
