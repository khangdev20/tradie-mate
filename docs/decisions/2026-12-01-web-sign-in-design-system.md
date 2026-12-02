# ADR-0019: Rebuild the web sign-in page on the shared design system, with pointer-first control sizes

## Metadata

- **Date created:** 2026-12-01
- **Status:** `STATUS: APPROVED` <!-- Valid values: PENDING_HUMAN_APPROVAL | APPROVED | REJECTED -->
- **Scope of impact:** `tradie-mate-web/src/app/sign-in/` (presentation only), `packages/ui` (`ds/Button.tsx`, `dash/Controls.tsx`), `docs/specs/2026-11-30-ui-component-system-greenfield.md` (wording, after approval). Amends ADR-0016 §3.3 for the sign-in route.
- **Related design:** canvas board `Web · Sign in` (`docs/design/SignInWeb.dc.html`, placed after Tradie sign-up in the Web desktop row), `docs/design/design-rules.json` v2.2
- **Related decisions:** [ADR-0016 Business panel sign-in](2026-11-30-auth-step-3-business-panel-sign-in.md) (this ADR changes its UI only, not its behaviour), [ADR-0012 auth hardening](2026-11-30-auth-step-1-hardening.md), [web dashboard component library](2026-11-29-web-dashboard-component-library.md), [panel visual hierarchy](2026-11-30-business-panel-visual-hierarchy.md)

---

## 1. Context & Problem to Solve

- The web sign-in page that ADR-0016 added is hand-built. It uses a CSS module (`sign-in.module.css`) with the v2 tokens (`--bg-base`, `--cta-pale`, `--stone`, `--r-*`, `--sp*`), a bordered card with `--shadow-card`, 1px stone input borders and two `aria-pressed` buttons for the method toggle. It does not use `@tradiemate/ui`. The UI component spec (2026-11-30) says new work uses the `tm-*` tokens, flat surfaces, no new shadows, and the shared components, and it lists the v2 recipes as deprecated.
- No design existed for it. The canvas only had mobile sign-in boards. A web board now exists: a split layout (forest panel with the invoice motif on the left, the form on the right), the same three sign-in methods, and the same error and code-sent states.
- Control sizes disagree. The design system sets a 44px minimum target and 56px fields for mobile-first forms. For a mouse, the design review found them too large. The panel boards were reduced to 38px buttons, 32px tabs and chips, and the new sign-in board uses 38px buttons, 40px fields and a 32px segmented control. ADR-0016 §3.3 still requires 44px targets (48px preferred) and its verification plan checks a 48px sign-in button. Those lines now conflict with the board.
- Part of the traffic is touch. Tradies open the panel from a phone browser, so a fixed 38px control would fail the touch target guidance on that device.

---

## 2. Proposed Options & Trade-offs

### Option A (proposed): rebuild the UI from the shared kit, size controls by pointer type

**Presentation only.** The Better Auth calls, `return_to` validation, provider-origin allowlist, rate-limit messages, focus rules and the `/sign-in/complete` step stay exactly as ADR-0012 and ADR-0016 define them.

1. **Layout.** Follow the board: a forest panel and a form column. They sit side by side on wide screens and stack on narrow ones, with the forest panel first. The hero tagline and the invoice slip are decorative; the slip is `aria-hidden`. Render the tagline as a paragraph, not a heading, so the page keeps one `h1` ("Sign in") with no heading before it.
2. **Components.** Use `Button` (`primary`, `outline`), `Segmented` (method toggle, `radiogroup` with arrow-key support already built), `DashField` and `DashInput`, and `Icon` for the error line. Use `tm-*` tokens only. Delete `sign-in.module.css`. Error and status text keep their current wording and `role="alert"` and `role="status"`.
3. **Sizes.** Pointer-first values, with a touch floor:
   - `Button size="sm"`: 38px, radius 8, 14px text (was 40px, radius 10, 13px). This is the size the panel boards now show, so the panel code catches up without touching its 59 call sites.
   - `Segmented` options: 32px, 13px text.
   - `DashInput` gets a `size` prop. `"sm"` is 40px, radius 8, 14px text, and is used by sign-in. The default stays 48px, because the panel boards still draw 48px fields.
   - On `(pointer: coarse)` every one of these controls rises to at least 44px. Tailwind 4's `pointer-coarse:` variant does this, so no JavaScript is involved. WCAG 2.5.8 (24px minimum target) is met at every size.
4. **Forgot password (amended by ADR-0020).** The "Forgot your password?" link on email sign-in now goes to `/forgot-password`; the reset form itself is `/reset-password?token=…` (ADR-0020). The "New to TradieMate? Create your account in the app first" line stays as plain text. Dark mode is not drawn; the web and panel are light by default.
5. **Docs.** After approval, update the UI component spec rule on targets to read: 44px minimum for touch, 32–40px allowed where the primary pointer is a mouse. In ADR-0016, §3.3 and the 48px check are superseded for this route by this ADR.

**Advantages**

- One kit and one token set for the sign-in page, the panel and the marketing site.
- Fixes the oversize controls on desktop without lowering the touch target on phones.
- No change to auth behaviour, so ADR-0012 and ADR-0016 verification still holds.

**Disadvantages / trade-offs**

- `Button size="sm"` becomes 2px shorter and 1px larger in text everywhere it is used, including the marketing header and flow buttons. The effect is small and desktop-only, but it needs a visual pass.
- The panel board fields (48px) and the sign-in fields (40px) differ until the panel decides on its fields.
- Two sizes per control (pointer fine and coarse) are one more thing to test.

**Risks & mitigation**

| Risk | Mitigation |
|---|---|
| A shared-kit change shifts layouts in the panel or marketing pages | Compare the panel and marketing pages before and after at 1440px and 390px; keep the change to the three listed sizes |
| `pointer: coarse` is not reported on some hybrid laptops, which then get small controls | Acceptable: those devices have a mouse or trackpad, and 38–40px still exceeds the 24px WCAG minimum |
| The rebuilt page regresses sign-in behaviour | The form logic file stays as it is; add tests for `return_to` handling and the provider-origin check if none exist |

### Option B (alternative considered): keep the hand-built page, only fix tokens and shadow

- **Why not chosen:** it removes the visible token mismatch but keeps a parallel set of controls, sizes and focus styles that must be kept in step with the kit by hand. It also leaves the control sizes the review asked to change.

### Option C (alternative considered): keep the current design-system sizes (56px fields, 56px buttons)

- **Why not chosen:** the design review judged them too large for a mouse. It also leaves the sign-in page inconsistent with the panel boards.

---

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader

- One `h1` ("Sign in"). The forest-panel tagline is a paragraph. The invoice slip and grid are decorative and hidden from assistive technology.
- The method toggle is a `radiogroup` with a visible label and `aria-checked`, as `Segmented` already provides. Each field keeps a visible `label` tied to its input. Errors use `role="alert"` and are linked with `aria-describedby`. Send and sign-in progress use `role="status"`.

### 3.2. Keyboard & Navigation

- Tab order follows the visible order: method toggle, field, submit, then the Apple and Google buttons. After a successful code send, focus moves to the code field. After "Change number", focus returns to the phone field. Both rules exist today and must remain.
- Focus ring: the kit's `focusRing` (2px, 2px offset) on every control. Arrow keys move within the toggle. Enter submits the form.

### 3.3. Visual, Cognitive & Motor

- Text contrast on the board's colours (checked against the token values): muted `#605E58` on `#FAFAF8`, placeholder `#686660` on `#F3F2EE`, error `#A32B2A` on `#FCEBEB`, white on `#2E6B45`, and the pale-green tagline `#A9C3B1` on `#1F3D2B` all meet 4.5:1.
- Target sizes: 38–40px with a mouse, at least 44px on touch (`pointer: coarse`), and never below the 24px WCAG 2.5.8 minimum. Verify at 200% text size and at 390px without horizontal scrolling.
- No motion is added. Respect `prefers-reduced-motion` for any transition on controls.

---

## 4. Verification Plan

- [x] `tradie-mate-web` type-check, lint and production build pass. `packages/ui` type-check/build pass; Business panel type-check passes. (Web has no test suite.)
- [ ] Sign-in behaviour is unchanged: phone code, email and password, Google and Apple start; `return_to` accepts only the configured panel origin and paths; a provider URL with another origin is refused; rate-limit and error messages show.
- [ ] Screenshots at 1440px and 390px match the `Web · Sign in` board. Under `pointer: coarse` emulation, every control is at least 44px high.
- [ ] Panel and marketing pages compared before and after the `Button sm` change; differences are limited to 2px height and radius.
- [ ] Keyboard: full flow with the keyboard only; arrow keys on the toggle; focus moves to the code field after sending; visible focus on every control.
- [ ] Screen reader (VoiceOver on macOS and iOS): one `h1`, labels read, errors announced once.
- [x] No reference to `sign-in.module.css` or the v2 tokens remains in the sign-in route.
- [x] The UI component spec wording and the note in ADR-0016 are updated after approval.

---

## 5. Human Sign-off

- **Decision:** `APPROVED`
- **Approver:** `khangdev20`
- **Date:** `2026-12-01`
- **Notes / conditions:** Confirmed: (1) `Button sm` becomes 38px for the whole kit, (2) fields on the panel stay at 48px for now while sign-in uses 40px, and (3) the "Forgot your password?" link ships with ADR-0020 (`/forgot-password` + `/reset-password`).
