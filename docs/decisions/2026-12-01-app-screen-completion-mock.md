# ADR-0031: Complete missing mobile app screens from approved design boards (mock data)

## Metadata
- **Date created:** 2026-12-01
- **Status:** `STATUS: APPROVED`
- **Scope of impact:** `tradie-mate-app`
- **Related spec:** `docs/design/canvas.json`, `docs/design/Settings.dc.html`, `docs/design/PayOptions.dc.html`, `docs/design/SiteIntro.dc.html`

---

## 1. Context & Problem to Solve
The mobile app (`tradie-mate-app`) already implements the majority of the `App ·` boards in
`docs/design/`. Auditing every `App ·` artboard against `src/screens/` showed three designed
screens with no React Native implementation:

### Platform classification of the design canvas
The canvas mixes four products. Only the first is `tradie-mate-app`:

| Canvas cluster | Boards | Workspace |
| --- | --- | --- |
| `App · …` (390×844, incl. dark variants) | 35 unique | `tradie-mate-app` — in scope |
| `Web · … (mobile)` + `Web · …` landing/offer/join/find/profile | 13 | `tradie-mate-web` — responsive customer website, **not** the app |
| `Site builder · …` (1440×900) | 9 | website add-on service (Next.js/Puck) — web |
| `Control panel · …` (1440×900) | 22 | business panel — web |

Note: `Web · Public profile (mobile)`, `Request a booking`, `Customer welcome`, `Customer guide`,
`Customer home`, `Customer tracking`, `Customer pays invoice` are 390px wide but are **responsive
website pages for customers**, not mobile-app screens.

One board is `App ·` tagged but belongs to the website add-on funnel: `SiteIntro.dc.html`
("App · Your website (add-on)"). Per `docs/specs/2026-11-28-business-website-and-panel.md`
("Set-up flow: 1. In the app, Profile, then Your website…"), this is an **in-app entry screen**;
the builder/editor/domain/published screens that follow are web. We port only the in-app entry.

| App design board | File | Status before |
| --- | --- | --- |
| App · Settings | `Settings.dc.html` | Missing |
| App · Other ways to pay | `PayOptions.dc.html` | Missing |
| App · Your website (add-on) | `SiteIntro.dc.html` | Missing |

`AccountScreen` already renders tiles/rows for Settings and "Your website" but only shows a
generic preview banner. `PaymentScreen` (Tap to Pay) has no path to the "Other ways to pay"
screen. This ADR covers porting those three already-approved boards into the existing mobile
design system with **mock data only** (no API/Stripe wiring), plus the navigation entries.

## 2. Proposed Options & Trade-offs
### Option A (Proposed): Port the approved boards using the existing `src/components/ds` library
- **Technical description:** New screens `SettingsScreen`, `WebsiteScreen`, `PayOptionsScreen`
  built from `Screen`, `NavHeader`, `ScreenFooter`, `SectionLabel`, `ListGroup`, `ListRow`,
  `SwitchRow`, `ExpandableOption`, `AmountField`, `Card`, `Banner`, `Button`. Mock state only.
  Register the routes in `ProfileNavigator`/`InvoicesNavigator`/`JobsNavigator`, extend
  `types.ts`, and replace the placeholder preview actions on `AccountScreen`/`ProfileScreen`.
- **Advantages:** Reuses the audited DS tokens (Inter scale, hairlines, 44px targets), keeps
  light/dark parity, minimal new code, consistent with the "prototype screens" pattern already
  used for Expenses/Readiness/Payout.
- **Disadvantages / Trade-offs:** "Dark mode" and notification toggles are local mock state;
  website setup ends in a preview banner because the site-builder lives in the web panel.
- **Risks & mitigations:** Duplicate `PayOptions`/`CashPaid` route names in two stacks — both
  stacks declare them, so navigation from the shared `PaymentScreen` is safe.

### Option B (Alternative considered): Reuse the legacy `src/components/ui` screens
- **Reason for not choosing it:** Deprecated; does not match the v2.2 design tokens or the
  dark-mode palette used by the approved boards.

## 3. Pre-Decision Human Accessibility & UX Audit
### 3.1. Semantics & Screen Reader
- Screen titles use `accessibilityRole="header"` (NavHeader / `AppText`).
- Toggles use `SwitchRow`, which exposes `accessibilityRole="switch"` and
  `accessibilityState={{ checked }}`; the whole row is the target.
- Payment methods use `ExpandableOption`, exposing `accessibilityState={{ expanded }}` and a
  rotating chevron that is hidden from the reader (decorative `Icon`).
- The mock QR is wrapped in `accessibilityRole="image"` with the label
  "Payment QR code for the customer to scan"; the website preview is labelled with the domain
  and value proposition. Icon-only back buttons carry explicit labels ("Back to profile").
- Status is never colour-only: "Xero · Connected" uses `StatusText` (dot + words).

### 3.2. Keyboard & Navigation
- Native `Pressable` controls keep the platform focus order. Collapsible panels expand in place
  below their trigger and collapse on a second press; no focus trap is required for an inline
  disclosure.
- Each screen has a 44×44 back control; the footer CTA is reachable after the scroll content.

### 3.3. Visual, Cognitive & Motor
- Contrast uses the existing AA palette tokens (`accent #2E6B45`, `text #1A1A1A`,
  `textMuted #605E58` on `#FAFAF8`).
- All interactive rows ≥ 44px (`size.touch` / `size.row`); buttons 56/52/44.
- States are given in words ("Payment link sent…", "Website setup preview") via `Banner`.
- `ExpandableOption` and `Switch` already respect Reduce Motion (`useReducedMotion`) for the
  chevron/knob animations.

## 4. Verification Plan
- [x] `npm run type-check` (tradie-mate-app) — passes.
- [x] `npm run lint` — 0 errors (pre-existing warnings only).
- [ ] Manual VoiceOver/TalkBack pass on the three new screens.
- [ ] Android/iOS visual pass for light + dark scheme.

## 5. Human Sign-off
- **Decision:** `APPROVED`
- **Approver:** User (chat request, 2026-12-01)
- **Date approved:** 2026-12-01
- **Notes / Attached conditions:** User instructed: "hoàn thiện full app screen… mock data trước
  nhé không cần wire api" (complete the full app screens, mock data first, no API wiring). This
  ADR records that instruction as approval for porting the three approved boards.
