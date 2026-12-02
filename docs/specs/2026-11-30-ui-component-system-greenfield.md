# Spec: TradieMate UI component system (greenfield)

**Date:** 2026-11-30  
**Status:** Spec for rebuild — source of truth for a consistent mobile app + business panel (+ marketing web) UI  
**Design source:** `docs/design/design-rules.json` v2.2 · Claude Design artboards under `docs/design/` (`*.dc.html`, `Site*.dc.html`)  
**Related ADRs:** mobile DS ([2026-11-28](../decisions/2026-11-28-mobile-ui-component-library.md)) · web marketing DS ([2026-11-28](../decisions/2026-11-28-web-ui-component-library.md)) · panel dash ([2026-11-29](../decisions/2026-11-29-web-dashboard-component-library.md)) · first-party schedule ([2026-11-30](../decisions/2026-11-30-business-panel-first-party-schedule-calendar.md))

---

## 1. Goal

Build the UI **from the design rules up**, as one coherent system:

| Surface | Runtime | Implementation home |
| --- | --- | --- |
| Mobile app | React Native | `tradie-mate-app/src/components/ds/` + `src/theme/` |
| Business panel | React DOM (Next) | `@tradiemate/ui` → `packages/ui/src/ds/` + `dash/` |
| Marketing / customer web | React DOM (Next) | Prefer converge on `@tradiemate/ui` over time; same tokens |

**Shared:** colour names, type scale, radii, component *behaviour and anatomy*, icon path set, a11y rules.  
**Not shared as one binary:** RN and DOM need separate component files (ADR: `packages/ui` is DOM-only). Consistency = **same contracts + same tokens**, not one React tree.

**Out of scope for this spec:** API wiring, navigation IA, calendar product features beyond listing schedule primitives. Deprecated: `tradie-mate-app/src/components/ui/*`, v2 class-recipe leftovers in `packages/ui` (`AppButton`, filled badges).

---

## 2. Global design rules (must hold everywhere)

From `design-rules.json` `rules[]` + contrast notes:

1. Flat surfaces, hairline dividers; brand green (`cta`) only for primary actions and positive status.
2. **No gradients** (except the marketing graph-paper grid, which draws lines). **No new box-shadows** (FAB may keep one shadow in dark).
3. Touch targets **≥ 44×44** where the primary pointer is touch (`pointer: coarse`), prefer 48–56 for primary field actions. Where the primary pointer is a mouse, **32–40px** controls are allowed (see ADR-0019). Body text ≥ 14px; absolute minimum 12px (captions/tabs only). Never below the WCAG 2.5.8 24px minimum.
4. Status = **7px (or 8px) dot + text**. Never colour alone. Status text colours use `*Text` tokens, never `*Dot`.
5. Icons: outline SVG, `currentColor`, stroke **1.75**, round caps/joins — one path catalog for app + web.
6. Light default for panel/marketing; mobile supports **light + dark** via theme (`dark*` tokens only on dark screens).
7. Font: **Inter** 400 / 500 / 600. Tabular nums for money and times.

### 2.1 Core tokens (light)

| Token | Hex | Use |
| --- | --- | --- |
| `canvas` | `#FAFAF8` | Page background |
| `surface` / white | `#FFFFFF` | Elevated panels, selected nav, inputs on fill |
| `fill` | `#F3F2EE` | Cards, sidebar, soft blocks |
| `fillButton` / `fillSoft` | `#EEEDE8` / `#F1EFE8` | Secondary button, segmented track, soft cards |
| `ink` | `#1A1A1A` | Primary text |
| `muted` | `#605E58` | Secondary text (AA on canvas) |
| `subtle` | `#686660` | Tertiary on fill |
| `hairline` / `hairlineStrong` | `#E8E6E0` / `#C9C6BD` | Dividers / strong borders |
| `cta` / `ctaHover` | `#2E6B45` / `#1F3D2B` | Primary button, links, positive accent |
| `ctaTint` / `ctaTintText` | `#EAF1EC` / `#1F3D2B` | Quiet positive surfaces |
| `warnTint` / `warnText` / `warnDot` | `#FBF3E2` / `#8A5203` / `#BA7517` | Waiting / attention |
| `dangerTint` / `dangerText` / `dangerDot` | `#FCEBEB` / `#A32B2A` / `#D94140` | Blocking / overdue |
| `neutralDot` | `#9A978E` | To-do / not started (with text) |
| `track` | `#D3D1C7` | Switch off, meters |
| `workspace` | `#2F5D8A` | Org avatar tile (panel) |

Web marketing extras: `forest`, `onForest*`, `leaderDots`, layout container 1120 / 1440 — see `design-rules.web`.

### 2.2 Type & radius

| Role | Size / weight | Notes |
| --- | --- | --- |
| Screen / page title | 28–32 / 600, ls −0.6 to −0.8 | Mobile large title 28; panel h1 32 |
| Section title | 16–17 / 600 | |
| Body | 15–16 / 400 | Muted 14–15 |
| Caption | 12–13 / 400–500 | |
| Button label | 15–17 / 500 | |
| Eyebrow / cap | 12 / 600, ls ~1, `cta` | Uppercase labels |

Radii (allowed set in rules): **button 12**, **card 16**, control 10–12, pill 999, mock/marketing card 20–24.

---

## 3. Architecture for a greenfield rebuild

```
design-rules.json  →  tokens (palette + type + radius)
                   ↓
        ┌──────────┴──────────┐
        │  Component contracts │  (this spec: props, anatomy, a11y)
        └──────────┬──────────┘
     ┌─────────────┼─────────────┐
     ▼             ▼             ▼
  App RN ds/   packages/ui ds/  packages/ui dash/
  (mobile)     (DOM primitives) (panel shell + data)
```

**Layers**

| Layer | Contents | Consumers |
| --- | --- | --- |
| **L0 Tokens** | Colours, type, space, radius, motion | All |
| **L1 Foundations** | Text, Icon, Focus ring, Portal/overlay primitives | All |
| **L2 Actions** | Button, IconButton, TextButton, Fab, Link | All |
| **L3 Inputs** | Field, Textarea, Switch, Segmented, Chip, Select… | All |
| **L4 Feedback** | Status, Banner, EmptyState, Toast/live region | All |
| **L5 Content** | Card, ListRow, Avatar, Pill, Stat, Chart, Table | Mostly shared patterns |
| **L6 Chrome** | Screen/Nav/Tabs (mobile) · Shell/Sidebar/PageHeader (panel) | Platform-specific |
| **L7 Domain** | ScheduleJobCard, Enquiry row, Invoice row… | Product-specific, still token-bound |

Rebuild order: **L0 → L1 → L2 → L3/L4 → L5 → L6 → L7**. No feature screen until L2–L4 exist in catalog.

---

## 4. Component inventory & specs

Each entry: **purpose**, **anatomy**, **variants**, **sizes**, **a11y**, **platforms**.  
Token names map to `--tm-*` (web) / theme palette (RN).

---

### L1 — Foundations

#### 4.1 Text (`AppText` / typographic styles)
- **Purpose:** Single type ramp; no ad-hoc font sizes in screens.
- **Variants:** `display` (28–32), `title`, `body`, `bodyMuted`, `caption`, `eyebrow`, `numeric`.
- **A11y:** Allow font scaling; cap multiplier on huge display numbers (~1.3).
- **Platforms:** App + Panel + Web.

#### 4.2 Icon
- **Purpose:** One outline set (home, calendar, message, settings, …).
- **Spec:** 24 viewBox default; sizes 18 / 20 / 24; stroke 1.75; decorative → hide from AT; meaningful → `aria-label` / RN `accessibilityLabel`.
- **Platforms:** Shared path catalog; RN `react-native-svg` vs DOM `<svg>`.

#### 4.3 Focus / Press
- **Web:** `:focus-visible` 2px `cta`, offset 2; on forest/dark surfaces use light ring.
- **RN:** system focus where relevant; min hitSlop to 44.

---

### L2 — Actions

#### 4.4 Button
| Variant | Visual |
| --- | --- |
| `primary` | `cta` fill, white label; hover `ctaHover` |
| `secondary` | `fillButton` / `fillSoft`, ink |
| `outline` | transparent, 1px `hairlineStrong`, ink; hover `fill` |
| `text` | transparent, `cta` label 15/500 |
| `onForest` / `outlineOnForest` | Marketing/panel dark band only |

| Size | Height | Radius | Use |
| --- | --- | --- | --- |
| `xl` | 56 | 16 | Marketing CTAs |
| `lg` | 56 | 12 | Forms, mobile primary |
| `md` / panel default | 48 | 12 | Panel chrome (optional) |
| `sm` | 40–44 | 10–12 | Nav, dense panel actions |

- **States:** disabled opacity ~0.45; loading spinner replaces icon.
- **A11y:** `button`; loading → `busy`; icon+text or labelled icon-only elsewhere.
- **Platforms:** All. Panel denser `sm` allowed; mobile primary stays taller (56).

#### 4.5 IconButton
- **Size:** 44×44 hit; visual 40–44.
- **Appearance:** `plain` | `soft` (fill circle/rounded).
- **A11y:** **required** accessible name.
- **Platforms:** All.

#### 4.6 Fab (mobile)
- **Spec:** 56 circle, `cta`, white plus, 20px from right above tab bar; dark: `darkFill` + allowed shadow.
- **A11y:** required label (e.g. “New job”).
- **Platforms:** App only.

#### 4.7 TextLink / Link
- **Spec:** `cta`, underline on hover (web); min-height 44 hit area.
- **Platforms:** Panel + Web; App uses text Button or Pressable link role.

---

### L3 — Inputs

#### 4.8 TextField / PhoneField / Textarea
- **Field:** height 56 (mobile) / 48–56 (panel); `fillButton` bg; radius 12; no resting border; **focus 1.5px `cta`**.
- **Label:** 13 muted above or floating; always programmatically associated.
- **Textarea:** min-height ~84, same fill, 15/16 body, padding 12×16.
- **A11y:** label, error text linked, `invalid` when error.
- **Platforms:** All (panel may use slightly denser height).

#### 4.9 Switch
- **Spec (rules):** track ~52×32 (web dash often 44×26 — **normalize to ≥44 height hit**, visual 44×26 or 52×32); on `cta`, off `track`; white thumb.
- **A11y:** `switch` + `checked`.
- **Platforms:** All.

#### 4.10 Segmented
- **Track:** `fillSoft` / `fillButton`, radius 10–12, padding 3–4.
- **Segment:** min-height 40–44, radius 8–10, 13–14/500 muted; **selected** white surface, ink/500–600.
- **A11y:** `radiogroup` + `radio` / `aria-checked`; arrow keys.
- **Platforms:** All (Day/Week, periods, filters).

#### 4.11 Chip / FilterChip
- **Height:** 40–44 pill; off `fillButton` ink; on **ink bg + white text** (or panel count chip).
- **FilterChip + count:** trailing muted count; `aria-pressed`.
- **Platforms:** All.

#### 4.12 DayToggle / DayPicker
- **Spec:** 44 high, radius 12; on = ink + white; off = transparent + muted + 1px `hairlineStrong`.
- **Platforms:** App primary; panel if scheduling filters need it.

#### 4.13 SelectableRow
- **Spec:** ~68 row; avatar + name + meta; 26 check circle (on: `cta` + white tick; off: `hairlineStrong` ring).
- **A11y:** `checked` / selected.
- **Platforms:** App; panel for multi-select tables may use row selection instead.

#### 4.14 ExpandableOption
- **Spec:** ~72 row; 44 fill icon circle; title 16/500 + meta 14 muted; chevron rotates when open.
- **A11y:** `expanded`.
- **Platforms:** App; panel settings accordions can reuse pattern.

#### 4.15 OTP / NumberPad / AmountField / SignaturePad / SlideAction
- Per `design-rules.components` (otp 6×64, numberPad 60 keys, slideAction 64 pill, signature white r20).
- **Platforms:** **App** (and customer web pay flows where designed). Not panel core.

---

### L4 — Feedback

#### 4.16 StatusDot + StatusText
- **Dot:** 7–8px; tones positive / warning / danger / neutral.
- **Always** adjacent text using `*Text` or ink/muted.
- **Platforms:** All.

#### 4.17 Banner / Notice
- **Radius 16**, pad ~16×18; title 16/600 + body 14.
- **Tones:** danger / warn / cta / fill (neutral).
- **A11y:** danger → `alert` + live region polite.
- **Platforms:** All.

#### 4.18 EmptyState
- Dashed or quiet card; icon in soft circle; title + body + optional CTA Button.
- **Platforms:** All.

#### 4.19 ProgressSegments
- 6px bars, radius 3, gap 4; colour by status (`cta` / warn / track).
- **Platforms:** App; panel onboarding if needed.

---

### L5 — Content

#### 4.20 Card / DashCard
| Tone | Fill | Border |
| --- | --- | --- |
| `fill` | `fill` | optional hairline |
| `surface` | white | hairline (panel hierarchy) |
| `outline` | white/canvas | `hairlineStrong` |

- **Radius 16**, padding 20–24 (panel cards 16–24). **No shadow.**
- **Platforms:** All (`Card` mobile; `DashCard` panel).

#### 4.21 ListRow / InboxItem
- Flat row, hairline bottom, min-height 56–60; leading icon/avatar; title + meta; optional trailing.
- **Platforms:** App; panel lists may use DataTable instead.

#### 4.22 Avatar
- Circle initials; sizes 28 / 40 / 44 / 52 (app) · panel workspace 28–30 square radius 7–8 with `workspace` blue.
- Soft: `fillSoft` + ink; solid: ink + white initials.
- **Platforms:** All.

#### 4.23 Pill
- Min-height 28, pad 0 12, radius pill, white or tint bg, 12–13/500.
- **Platforms:** All.

#### 4.24 StatStrip / Metric / AmountTotal / LeaderRow
- StatStrip: 3 columns, value 22/600, label 13 muted, hairline dividers.
- AmountTotal: muted label left, 40/600 value right.
- LeaderRow: label … dotted leader … value (panel reports).
- **Platforms:** App + Panel (LeaderRow panel-heavy).

#### 4.25 BarChart
- ~90–120 tall; inactive `chartBar`; active `cta`; 12 muted labels; `role="img"` + summary label.
- **Platforms:** App + Panel.

#### 4.26 DataTable (+ DetailPanel)
- Header 13 muted; row min 56; numeric right + tabular nums; selected row fill + optional 3px `cta` inset.
- Detail panel ~340px (artboard pattern).
- **A11y:** real `<table>` or grid with column headers.
- **Platforms:** **Panel** (and dense web tools).

#### 4.27 SearchInput
- Height 44; icon leading; `fillButton` or white + hairline; radius 10–12.
- **Platforms:** Panel + Web; App search fields via TextField.

#### 4.28 Eyebrow / CardHeading / Page section title
- Eyebrow: 12/600 ls 1 `cta`.
- CardHeading: 16–17/600 ± lead 13 muted.
- **Platforms:** Panel + Web; App Section title.

---

### L6 — Chrome

#### 4.29 Mobile: Screen, NavHeader, LargeTitle, BottomTabBar
| Component | Spec |
| --- | --- |
| **Screen** | `canvas` bg; safe area; optional scroll |
| **NavHeader** | ~100 incl. status inset; 44 back; 17/600 centred title; optional cta text action; hairline bottom |
| **LargeTitle** | 28/600 ls −0.6; top pad ~52; optional 44 icon right |
| **TabBar** | 60 tall; 4 tabs; icon 24 + label 12/500; active ink/600; hairline top |

- **Platforms:** App only.

#### 4.30 Panel: DashLayout, Sidebar, ShellHeader, PageHeader, DashboardPage
| Component | Spec |
| --- | --- |
| **DashLayout** | Full-height sidebar + content column (header then scrolling main) — Option B shell |
| **Sidebar** | Width 248; `fill` bg; `hairlineStrong` edge; brand; nav groups; active = white + **3px cta inset** + ink; Back to app |
| **DashboardShellHeader** | Content-column only; `surface`; `hairlineStrong` bottom; AccountMenu (team + settings + sign out) |
| **PageHeader** | h1 32/600; lead/status; actions; hairline under for hierarchy |
| **DashboardPage** | PageHeader + children only (no remounting sidebar) |
| **AccountMenu** | min-height ~40–48; avatar initials `workspace`; menu settings + sign out |

- **Platforms:** Panel (and any future desktop shell).

#### 4.31 Marketing: SiteHeader, SiteFooter, Section, forest bands
- Per `design-rules.web` + existing web DS. Converge tokens with panel over time.
- **Platforms:** Marketing web.

---

### L7 — Domain (still DS-bound; build as needed)

Build only when a screen needs them; still follow tokens and status rules.

| Component | Surface | Notes |
| --- | --- | --- |
| **ScheduleJobCard** | Panel (+ future app schedule) | Assignee, time, work, customer, suburb, status; compact/expanded; DnD hooks |
| **ScheduleWeekGrid / DayBoard / Toolbar** | Panel | First-party calendar kit; no FullCalendar |
| **DayTimeline** | Panel Overview | Crew lanes + now indicator |
| **UnassignedJobsPanel** | Panel Schedule | List + drag source; customer visible |
| **Enquiry row / Payment row / Review row** | Panel | ListRow or table row patterns |
| **JobListItem / JobStatus** | App | Mobile jobs |
| **PhotoTile / TemplateThumbnail** | App / Panel | Media placeholders |
| **Map / Track chrome** | App / customer web | Product-specific |

---

## 5. Consistency matrix (same name ≈ same meaning)

| Concept | App | Panel |
| --- | --- | --- |
| Primary action | `Button` primary 56 | `Button` primary; dense `sm` in toolbars |
| Quiet positive | `ctaTint` banner | same |
| Waiting | warn tint + warnText + dot | same |
| Navigation chrome | TabBar + NavHeader | Sidebar + ShellHeader |
| Page title | LargeTitle / NavHeader | PageHeader h1 |
| Selection control | Segmented / Chip | Segmented / FilterChip |
| Status | StatusText | StatusText |
| Card | Card fill | DashCard surface/outline |

Do **not** invent a second green, a filled “success badge”, or shadow cards on one surface only.

---

## 6. Catalogs & acceptance

1. **Mobile** `__DEV__` Design Catalog: every L1–L5 + L6 mobile, light/dark toggle.  
2. **Panel/Web** `/dash-design` or Story-style page: every DOM ds + dash primitive, noindex in prod.  
3. **Acceptance per component:** matches token table; ≥44 hit; focus visible; status has text; no gradient/shadow regressions; RN and DOM catalogs show the same variant names.

---

## 7. Suggested rebuild sequence

1. Freeze **L0 tokens** from `design-rules.json` (single generator → RN theme + `tokens.css`).  
2. Ship **L1–L2** + catalog on app and `@tradiemate/ui`.  
3. Ship **L3–L4**.  
4. Ship **L5** shared content.  
5. Wire **L6** chrome; delete deprecated `components/ui` and v2 recipes as screens migrate.  
6. Add **L7** domain (schedule kit, etc.) against this foundation — not the other way around.

---

## 8. Explicit non-goals

- One npm package that runs on both RN and DOM.  
- Third-party full UI kits (Paper, Tamagui, shadcn wholesale) or full calendar SaaS for shell UI.  
- Pixel-forking every artboard into a unique component — **reuse** ListRow/Card/Status before inventing.

---

*This document is the greenfield checklist. Implement against it; when design-rules.json changes, update §2 and the affected component rows in §4 in the same PR.*
