# ADR: Business panel visual hierarchy — clearer zones and highlights

## Metadata
- **Date created:** 2026-11-30
- **Status:** `STATUS: APPROVED`
- **Scope of impact:** `packages/ui` (`dash` shell + cards/nav), `tradie-mate-business/panel` (consumes only)
- **Related decisions:** [shell header Option B](2026-11-30-business-panel-shell-header-account.md) · [dashboard component library](2026-11-29-web-dashboard-component-library.md)
- **Related design:** `docs/design/Site*.dc.html`, `--tm-*` in `packages/ui/src/styles/tokens.css`

---

## 1. Context & Problem to Solve

- After the Option B shell (full-height sidebar + content-column header), the panel reads as **one flat wash**: canvas `#FAFAF8`, sidebar fill `#F3F2EE`, hairlines `#E8E6E0`, and white surfaces sit too close. Zones (sidebar / header / main / cards) do not separate clearly — “khói”, monotonous, weak highlight.
- Active nav is only a soft white pill; outline cards often use `border-tm-hairline` on canvas so panels dissolve into the page; primary CTAs compete with muted chrome.
- Constraints: stay on existing `--tm-*` tokens (no new purple/glow fashion); no colored blur shadows; keep WCAG AA; do not change IA or routes — **visual hierarchy only**.

---

## 2. Proposed Options & Trade-offs

### Option A (Proposed): Zone contrast + accent highlights with existing tokens

Clarify three planes and one accent language:

| Zone | Treatment |
| --- | --- |
| **Sidebar** | Keep `bg-tm-fill`; divider `border-tm-hairline-strong` (not hairline); active nav = `bg-tm-surface` + left **3px `bg-tm-cta`** bar (or inset ring) + ink weight |
| **Shell header** | `bg-tm-surface` on the content column; bottom border `hairline-strong`; account trigger stays bordered surface |
| **Main** | Page background stays `tm-canvas`; default **DashCard** preference: `surface` (white) or `outline` with `hairline-strong` + white fill so cards lift off canvas |
| **Highlight** | Primary actions already `tm-cta`; badges/dots/eyebrow unchanged; optional stronger section separators under `PageHeader` (`border-b hairline` + spacing) |

- **Technical description:** Adjust classes in `Sidebar`, `DashLayout`/`DashboardShellHeader`, `DashCard` defaults / call-site tones where cards currently blend, and nav active state. No token hex changes unless a single documented `--tm-main` alias is needed (prefer reusing canvas/surface/fill). No layout geometry change beyond borders/backgrounds.
- **Advantages:** Fixes “fog” with design-system colours; matches Site* intent (sidebar fill vs white main); low risk.
- **Disadvantages / Trade-offs:** Slightly busier chrome; some pages that forced `outline` on canvas may need a one-line tone tweak.
- **Risks:** Over-accenting every card → mitigate by only strengthening shell + active nav + card edge, not adding shadows everywhere.

### Option B (Alternative): Add elevation shadows

- Use v2 `shadow-hairline` / soft card shadow under header and cards.
- **Reason for not choosing as default:** Design rules discourage decorative shadow stacks; Option A’s border/plane contrast is enough and closer to the flat Site* artboards.

### Option C (Alternative): Darker sidebar / forest rail

- Sidebar → forest or ink rail with light nav text.
- **Reason for not choosing:** Large brand departure from Site* artboards and approved light-only dashboard ADR; higher a11y re-check cost.

---

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader
- No structure change: still `<aside>` / `<header>` / `<main>`; active link keeps `aria-current="page"`. Accent bar is decorative (`aria-hidden` or CSS only).

### 3.2. Keyboard & Navigation
- Focus rings unchanged (`focusRing` on CTA). Stronger borders must not reduce focus contrast.

### 3.3. Visual, Cognitive & Motor
- Stronger borders use `hairline-strong` (`#C9C6BD`) on fill/canvas — improves region parsing without relying on colour alone.
- Active nav: weight + surface + accent (not colour alone).
- CTA green on white remains AA; do not lighten ink/muted.
- Touch targets unchanged from the recent size pass (~40–44px).
- No new motion.

---

## 4. Verification Plan
- [x] Type-check `@tradiemate/ui` + business panel
- [ ] Spot-check Overview, Schedule, Enquiries: sidebar vs main vs cards readable at a glance
- [ ] Active nav and primary button remain the strongest green accents
- [ ] *(If browser available)* snapshot `/dashboard` and `/dashboard/schedule`

---

## 5. Human Sign-off
- **Decision:** `APPROVED` — Option A
- **Approver:** Product owner (chat approval)
- **Date approved:** 2026-11-30
- **Notes / Attached conditions:** Zone contrast + accent highlights with existing `--tm-*` tokens.
