# ADR: Business panel shell top header with team / account dropdown

## Metadata
- **Date created:** 2026-11-30
- **Status:** `STATUS: APPROVED`
- **Scope of impact:** `tradie-mate-business/panel`, `packages/ui` (`dash` shell)
- **Related spec:** `docs/specs/2026-11-28-business-website-and-panel.md`
- **Related decisions:** [ADR-0006 Business service](2026-11-28-business-website-service-architecture.md) · [web dashboard component library](2026-11-29-web-dashboard-component-library.md) · [move dashboard to panel](2026-11-29-move-dashboard-to-business-panel.md) · [panel sign-in](2026-11-30-auth-step-3-business-panel-sign-in.md)

---

## 1. Context & Problem to Solve

- The dashboard shell now keeps the **sidebar as a left column** and scrolls only `<main>`. That is correct for nav, but the panel still has no real **app chrome header**.
- Account controls today are a temporary full-width `panel-session-bar` with only **Sign out**. Team / workspace identity lives in the **sidebar** (`WorkspaceSwitcher`), which matches the older `Site*` artboards but not the product ask.
- Product ask: the shell needs a **top header** that shows **team or account** information and a **dropdown** (switch team / open settings / sign out). Page titles (`PageHeader` h1) stay inside each route’s content — this ADR is about the **shell header**, not replacing page headers.

### Constraints
- Keep the approved sidebar nav groups and `aria-current` behaviour.
- Prototype may keep sample team/account labels; live session wiring (org name, role, multi-workspace list, Core sign-out) can reuse the existing panel session context and Core `/sign-out` path already used by `PanelSessionGate`.
- Do not invent a second auth store. Follow ADR-0016 for sign-out and session.
- Touch targets ≥ 44px; dropdown must be keyboard-accessible (same bar as today’s `WorkspaceSwitcher`).

---

## 2. Proposed Options & Trade-offs

### Option A (Proposed): Full-width shell header above sidebar + main

```
┌──────────────────────────────────────────────┐
│ Shell header: brand strip optional | Team/Account ▾ │
├──────────────┬───────────────────────────────┤
│ Sidebar nav  │ PageHeader (h1) + content     │
│ (no workspace│ (scrolls independently)       │
│  switcher)   │                               │
└──────────────┴───────────────────────────────┘
```

- **Technical description:**
  - Add `DashboardShellHeader` in `packages/ui/src/dash/` (client): left area can stay minimal (or empty when brand stays in the sidebar); **right** = team/account trigger + menu.
  - Menu items (prototype, then wire): current business name + role meta; optional other workspaces; **Business settings** → `/dashboard/settings`; **Sign out** (panel wires Core sign-out; UI exposes a callback/`onSignOut` slot so `packages/ui` stays app-agnostic).
  - Lift the existing `WorkspaceSwitcher` interaction patterns (Escape, arrow keys, focus return, `aria-haspopup` / `aria-expanded` / `role="menu"`) into the header account control — either relocate the component or extract a shared menu primitive.
  - Compose in `DashLayout` (or `dashboard/layout.tsx`): header `shrink-0` full width; below it a `flex-1 min-h-0` row of sidebar + scrolling main.
  - **Remove** `WorkspaceSwitcher` from the sidebar.
  - **Remove** the temporary `panel-session-bar`; sign-out lives in the header dropdown. Session notices (profile changed, errors) move into the header as a polite alert region or a slim banner under the header — not a second competing bar.
- **Advantages:** Matches the asked UX; one place for identity; sidebar is nav-only; kills the ad-hoc session bar.
- **Disadvantages / Trade-offs:** Diverges from current `Site*` artboards (workspace under the logo). Slightly less vertical space for content.
- **Risks & mitigations:**
  - *Artboard drift:* document in this ADR; update artboards later if needed.
  - *Sign-out in a presentational package:* pass `onSignOut` / slots from the panel so UI does not import panel APIs.
  - *Double headers:* keep shell header for identity; keep `PageHeader` for the page title only.

### Option B (Alternative): Header only over the main column

```
┌──────────────┬───────────────────────────────┐
│ Sidebar      │ Shell header (team/account ▾) │
│ (full height)├───────────────────────────────┤
│              │ Page content                  │
└──────────────┴───────────────────────────────┘
```

- **Reason for not choosing as default:** Account chrome usually spans the whole app; a main-only bar can look like page chrome and fights the page `PageHeader`. Still acceptable if Option A feels too heavy — can fall back without changing the dropdown contents.

### Option C (Alternative): Keep workspace in sidebar; add a thin account-only top bar

- **Reason for not choosing:** Splits team and account across two chrome regions; user asked for team/account **in the header**.

---

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader
- Shell uses `<header>` for the top chrome; sidebar stays `<aside>`; content stays `<main id="main">`.
- Account control: `<button aria-haspopup="menu" aria-expanded>` opening a `role="menu"` with `role="menuitem"` actions.
- One page `<h1>` remains in `PageHeader` inside main — shell header must **not** introduce another `h1` (brand text is not a heading, or is visually hidden / `p`/`span`).
- Sign-out and settings labels are text, not icon-only.

### 3.2. Keyboard & Navigation
- Tab order: skip link → header controls → sidebar nav → main.
- Dropdown: Escape closes and returns focus; Arrow Up/Down (and Home/End) move between items; Tab cycles within menu while open (same as current `WorkspaceSwitcher`).
- `:focus-visible` ring on trigger and every menu item (existing `focusRing` token).

### 3.3. Visual, Cognitive & Motor
- Trigger min height ≥ 44px (prefer 48px).
- Do not rely on colour alone for role/status; show text meta (e.g. “Owner · 3 people”).
- No new motion beyond existing open/close; respect `prefers-reduced-motion`.
- Contrast: ink / muted on canvas/surface per `--tm-*` tokens.

---

## 4. Verification Plan
- [x] `npm run type-check -w @tradiemate/ui`
- [x] `npm run type-check` in `tradie-mate-business/panel`
- [ ] Manual: open/close dropdown with keyboard; Sign out still hits Core; settings link reaches `/dashboard/settings`
- [ ] Confirm sidebar no longer shows workspace switcher; no duplicate session bar
- [ ] *(If Playwright MCP available)* `browser_snapshot` on `/dashboard` for header/`aside`/`main` roles

---

## 5. Human Sign-off
- **Decision:** `APPROVED` — Option B (revised after review)
- **Approver:** Product owner (chat approval)
- **Date approved:** 2026-11-30
- **Notes / Attached conditions:** First shipped Option A; after visual review, switch to Option B — header sits in the content column only; sidebar is full-height and sits beside (visually above) the header.
