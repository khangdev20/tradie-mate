# ADR-0038: Migrate tradie-mate-app to `@tradiemate/ui-native` directly (spec Phase 4a–4c)

## Metadata
- **Date created:** 2026-12-02
- **Status:** `STATUS: APPROVED` <!-- Valid values: PENDING_HUMAN_APPROVAL | APPROVED | REJECTED -->
- **Scope of impact:** `tradie-mate-app` only (imports, 7 screens' presentation, shim/deprecated-component deletion, new render tests). **No change** to `packages/ui-native` components, logic, navigation, API, stores, i18n, copy or business rules. No new dependencies. No git commit.
- **Related spec:** [`docs/specs/2026-12-02-ui-native-package.md`](../specs/2026-12-02-ui-native-package.md) §9 (migration) and §10 (verification), Phase 4.
- **Related decisions:** [ADR-0034 ui-native extraction (Phases 1–2, APPROVED)](2026-12-02-ui-native-package-extraction.md) — this ADR executes its planned Phase 4 shim removal; [ADR 2026-11-28 mobile UI component library](2026-11-28-mobile-ui-component-library.md) — **a11y audit and contrast measurements stay in force**; [ADR-0015 scope freeze](2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md) — no B1–B8 boundary is crossed (no new package, provider, route or table; presentation-only work inside the existing app); [ADR-0032 tab bar parity](2026-12-01-mobile-tab-bar-design-parity.md).
- **Design source:** `docs/design/design-rules.json` v2.2 and the light/dark mobile board pairs in `docs/design/*.dc.html`.

---

## 1. Context & Problem to Solve

- Phases 1–2 (ADR-0034) moved the 37-component design system into `packages/ui-native` and left re-export shims in the app: `src/components/ds/{index,AppText,Button,TextField,IconButton,Icon}.ts`, `src/theme/index.ts`, `src/hooks/{useReducedMotion,useHaptics}.ts`. Every consumer still imports the shim paths.
- 13 screens still use the deprecated `src/components/ui/*` set (filled badges, 0.5px borders, MaterialCommunityIcons, static `Colors`, no dark mode). The 2026-11-28 ADR's follow-up ("redo each screen with ds, then remove the old ui") is exactly spec Phase 4.
- Verified facts (checked against the code):
  - 49 app files import `components/ds*` or `theme` (screens, navigators, `App.tsx`, `DesignCatalogScreen`, and `__tests__/components/ds/designSystem.test.tsx`). All are barrel or 5-file deep imports; all resolve through the shims today.
  - `useReducedMotion` shim consumer: `PasswordLevel.tsx`. `useHaptics` shim consumers: `InvoiceScreen`, `JobDetailScreen`, `PaymentScreen`, plus deprecated `ui/AppButton` and `ui/IconButton`.
  - Deprecated `ui/*` importers are exactly the 13 named screens. `ui/IconButton` has **zero** importers today.
  - Board coverage: of the 13 screens, **7 have a matching mobile board** (Dashboard→Main, JobList→Jobs, JobDetail→JobDetail, NewJob→NewJob, InvoiceList→Invoices, Invoice→Invoice, DocumentUpload→Documents partial). **6 have no mobile board** (SyncHealth, ABN, Integrations, Profile, VoiceAgent, QuickJob) — per instruction they are marked **"keep as is, decide later"** and are not touched in 4b/4c.
  - `packages/ui-native` exports everything the 7 screens need (Button, StatusText/StatusDot, TextField, FieldRow, EmptyState, SlideAction, Card, ListRow, Screen/ScreenFooter, NavHeader, LargeTitle, SectionLabel, StatStrip, Chip, IconButton, Fab, Banner, AppText, Icon, KeyValue/AmountSummary, useTheme/makeStyles, useReducedMotion, useHaptics). **No gap component is required** by the approved table (JobCard/ContactBar/StarRating/Toast are not needed: the existing screen structures are kept and restyled with the exported primitives).
- Constraint from the task: presentation only. Handlers, props, data flow, navigation params, copy and i18n keys stay exactly as they are. Where a board's layout would remove an existing control or navigation entry point (e.g. Main's single FAB vs Dashboard's four action buttons), the existing structure wins and only the visual language (tokens, type, spacing, status dots) follows the board.

---

## 2. Proposed Options & Trade-offs

### Option A (Proposed): Three ordered batches, board-matched screens only

**4a — Mechanical (no visual change).**
1. Replace every import of `../../components/ds*` (barrel + deep) and `../../theme` (and `../theme`, `../../../src/theme`, `../../../src/components/ds` in tests) with `@tradiemate/ui-native`, in `src/` and `__tests__/`.
2. Move `useReducedMotion` consumers (`PasswordLevel`) and `useHaptics` consumers (`InvoiceScreen`, `JobDetailScreen`, `PaymentScreen`) to the package export.
3. Delete the shims: `src/components/ds/*.ts` (6 files), `src/theme/index.ts`, `src/hooks/useReducedMotion.ts`, `src/hooks/useHaptics.ts`.
4. Prove resolution: grep shows zero imports of deleted paths; app Jest passes; a real `react-native bundle` (iOS, dev=false) succeeds (same proof as ADR-0034).
- Trade-off: touching ~50 files at once, but every edit is an import-line rewrite; rendered output is byte-identical because the shims already re-export the package.

**4b — Replace deprecated `ui/*` in the 7 board-matched screens** (table in §2.1). Mapping:
| Old | New | Notes |
|---|---|---|
| `AppButton` | `Button` | `title`→`label`; `variant` primary→primary, secondary/outline→secondary, danger→secondary (no danger variant exists; destructive actions keep their labels/handlers); `size` large→lg, medium→md, small→sm (44px, up from 36px); `icon` node→`icon` IconName where an equivalent exists |
| `StatusBadge` | `StatusText` (+`StatusDot`) | Filled badge → 7px dot + words. Variant→tone map below |
| `FormField` | `TextField` | Same controlled props (`value`, `onChangeText`, `keyboardType`, `hint`, `error`, `placeholder`); 56px filled input, visible label linked via `accessibilityLabel`, 1.5px focus ring, error live region |
| `EmptyState` (ui) | `EmptyState` (ds) | `description`→`message`, `iconName`→`icon` (IconName), `actionTitle`→`actionLabel` |
| `SlideToConfirm` | `SlideAction` | `text`→`label`; gains `adjustable` role + `activate` action + reduced-motion support |
| `AppCard` | `Card` | `variant` elevated→`tone="surface"`, surface→`tone="fill"` |

Status variant → tone map (colour is never the only channel; the label text is unchanged):
`success`→`positive`, `cta`→`positive`, `warning`→`warning`, `danger`→`danger`, `info`→`neutral`, `stone`→`neutral`. Invoice-specific: `SENT`→`warning` (board shows "Awaiting payment" amber), `DRAFT`/`VOID`→`neutral`.

**4c — Theme + icons in the 7 migrated screens only.**
- Replace static `Colors`/`Spacing`/`Radius`/`Typography` with `useTheme()` tokens via `makeStyles`, so dark mode works. Camera-modal overlay colours in DocumentUpload (black/white over the live camera) stay scheme-independent by design.
- Replace `MaterialCommunityIcons` with the package `Icon` **only where an equivalent name exists** (§2.2). Other icons stay and are listed in the report.
- Screens with no board are not touched.

**Deletion rule:** `src/components/ui/*` files are deleted only when grep shows zero importers. After 4b that is `AppCard.tsx`, `SlideToConfirm.tsx`, `IconButton.tsx`. `AppButton.tsx`, `FormField.tsx`, `StatusBadge.tsx`, `EmptyState.tsx` **remain** (still imported by the 6 keep-as-is screens) and keep their `@deprecated` markers.

- **Advantages:** smallest approved scope; every visual change is traceable to a board; dark mode and AA contrast arrive on the 7 screens; a11y improves (labels, roles, 44px targets, reduced motion); no package edits, no new deps.
- **Disadvantages / Trade-offs:** the app keeps two component sets until the 6 board-less screens get a design decision; `ui/*` cannot be fully deleted yet; migrated screens keep their existing structure where it differs from the board (e.g. Dashboard's four FAB-row actions, JobList's six filters) because removing them would change navigation/logic.
- **Risks & mitigations:** visual regressions → per-screen light+dark render tests + board comparison; import breakage → grep + type-check + Jest + Metro bundle after each batch; a11y regression → §3 audit + role/label assertions in the new tests; batch failure → fix or revert that batch before continuing (per instruction).

### Option B (Alternative considered): Migrate all 13 screens, inventing layouts for the 6 without boards
- **Reason for not choosing it:** violates the instruction to mark board-less screens "keep as is, decide later"; designing 6 screens without approved boards would be unapproved UI invention and would expand scope (ADR-0015 §5/§4 "Design artboards: implement screens only for in-scope or explicitly approved work").

### Option C (Alternative considered): Build gap components (JobCard, ContactBar, …) in the package to reach pixel parity
- **Reason for not choosing it:** explicitly forbidden by the task ("do not edit packages/ui-native components to suit a screen"); Phase 3 gap components are deferred by ADR-0034. Not needed: the approved table restyles existing structures with exported primitives.

### 2.1 Per-screen table (the approval surface)

| Screen | Old components used | Replacement | Matching board | Risk |
|---|---|---|---|---|
| **DashboardScreen** | `StatusBadge` (ui), `IconButton` (ds), MCI icons, static Colors | `StatusText`, `StatStrip`, `Card`, `ListRow`, `Button`, `Banner` (offline strip), `AppText`, `Icon`; keep SyncIndicator, unread dot, all 4 FAB-row actions & navigation | `Main.dc.html` + `MainDark.dc.html` ("Dashboard") | Medium — board's single-FB layout not adopted (would remove Quick Job / Scan Invoice / Offline Mode entry points); greeting/stats/next-job/later-today restyled only |
| **JobListScreen** | `FormField`, `StatusBadge`, `EmptyState` (ui), MCI, static Colors | `TextField` (search, leadingIcon search), `ChipGroup` (6 filters kept), `ListRow` + `StatusText`, `SectionLabel` (Today/Tomorrow/Upcoming), ds `EmptyState`, `IconButton` (add) | `Jobs.dc.html` + `JobsDark.dc.html` | Medium — board's 3-way segment not adopted (6 filters are existing logic); rows become flat hairline rows per board |
| **JobDetailScreen** | `StatusBadge`, `SlideToConfirm` (ui), MCI, static Colors | `NavHeader` + `StatusText`, `Card`, `Button` (Call/SMS, both soft per board), `SlideAction`, `SectionLabel`, `Icon`, `Button` (Generate Invoice); keep TradieMapView, notes TextInput, photos grid, all handlers | `JobDetail.dc.html` + `JobDetailDark.dc.html` | Medium — map stays app-owned (out of package scope); notes input kept multiline (TextField is single-line) |
| **NewJobScreen** | `FormField`, `AppButton` (ui), static Colors | `NavHeader` (close, label "Cancel"), `TextField` ×6 (same fields/props), `Button` lg "Schedule Job"; keep entitlement/offline/geocode logic | `NewJob.dc.html` + `NewJobDark.dc.html` | Low–medium — board's quote/photos fields not added (would change data flow); label-over-input pattern applied |
| **InvoiceListScreen** | `StatusBadge`, `EmptyState` (ui), MCI, static Colors | `LargeTitle`, `StatStrip` (Collected/Pending/Total kept), `ListRow` size lg + `StatusText`, ds `EmptyState`, `Icon` chevron | `Invoices.dc.html` + `InvoicesDark.dc.html` | Low — board's 3-way filter not added (no such logic exists); summary keeps 3 columns |
| **InvoiceScreen** (builder) | `AppButton`, `FormField` (ui), MCI, static Colors | `NavHeader`, `ListRow`-style item rows + `IconButton` (minus/plus/trash, labelled), `Chip` presets, `TextField` custom form, `Button` (Cancel/Add/Generate), `AmountSummary`/`KeyValue` + `Pill` (GST tag), `Icon` | `Invoice.dc.html` + `InvoiceDark.dc.html` ("Invoice Builder") | Medium — qty steppers & preset chips kept (board has none); copy incl. "GST FREE FOR APPRENTICES?" unchanged |
| **DocumentUploadScreen** | `AppButton`, `AppCard`, `StatusBadge` (ui), MCI, static Colors | `Button` (Scan/Re-upload/Check Status), `Card` surface, `StatusText`, `Icon` camera; keep progress bar, camera modal, OCR overlay, store logic | `Documents.dc.html` + `DocumentsDark.dc.html` (**partial**: doc rows/status/upload CTA match; camera modal & stepper have no board) | Medium — camera flow untouched; `clock-check-outline` icon has no package equivalent (kept) |
| **SyncHealthScreen** | `AppButton`, `EmptyState` (ui) | — | **No matching board** (Offline board is the dashboard's offline state, already implemented by dev/OfflineScreen) → **keep as is, decide later** | — |
| **ABNScreen** | `FormField` (ui), `Button` (ds deep import) | 4a import rewrite only | **No matching board** (SignUp board is 3-step account creation, not ABN activation) → **keep as is, decide later** | — |
| **IntegrationsScreen** | `AppButton`, `StatusBadge` (ui) | — | **No mobile board** (SiteIntegrations is the website; Settings board only shows a Xero row) → **keep as is, decide later** | — |
| **ProfileScreen** (Account & Plan) | `StatusBadge`, `AppButton` (ui) | — | **No matching board** (Account board is implemented by AccountScreen; Profile board is the public customer-facing profile) → **keep as is, decide later** | — |
| **VoiceAgentScreen** | `AppButton` (ui) | — | **No matching board** → **keep as is, decide later** | — |
| **QuickJobScreen** | `FormField`, `AppButton`, `EmptyState` (ui) | — | **No dedicated board** (NewJob board has a different, quote-centric field set) → **keep as is, decide later** | — |

### 2.2 Icon replacement plan (4c, migrated screens only)

| MCI name | Package Icon | Screens |
|---|---|---|
| `arrow-left` | `arrowLeft` (or NavHeader back chevron) | Invoice, JobDetail |
| `chevron-right` | `chevronRight` (or ListRow chevron) | Dashboard, JobList, InvoiceList |
| `phone` | `phone` | Dashboard, JobDetail |
| `navigation` | `navigate` | Dashboard |
| `message-text` | `message` | JobDetail |
| `camera` | `camera` | JobDetail, DocumentUpload |
| `check-circle` | `checkCircle` | JobDetail |
| `plus` / `minus` | `plus` / `minus` | Dashboard, JobList, Invoice |
| `trash-can-outline` | `trash` | Invoice |
| `wifi-off` | `wifiOff` | Dashboard, JobDetail |

**Not replaced (no equivalent name; stay MCI, listed in the report):** `lightning-bolt` (Dashboard Quick Job FAB), `camera-document` (Dashboard Scan Invoice), `cloud-sync` (Dashboard Offline Mode), `alert-circle` (JobList unsynced mark), `clock-check-outline` (DocumentUpload under-review). Icons in the 6 keep-as-is screens and in shared components (`SyncIndicator`, `TradieMapView`, `JobListItem`) are untouched.

---

## 3. Pre-Decision Human Accessibility & UX Audit

The 2026-11-28 ADR audit stays in force. This change **improves** conformance on the 7 migrated screens and leaves the other screens exactly as they are.

### 3.1. Semantics & Screen Reader
- Every replacement control carries the package's audited semantics: `Button` → `button` role + `disabled`/`busy` state; `IconButton` → type-enforced `accessibilityLabel`; `SlideAction` → `adjustable` + `activate` action (double-tap confirms; the old `SlideToConfirm` had **no** role or action — net improvement); `StatusText` → dot **always** with text (old filled badge also had text; colour-only risk unchanged at zero); `TextField` → visible label linked by `accessibilityLabel`, error in a polite live region; `ChipGroup` → `radiogroup`/`selected`; `ListRow` → one accessible element with combined label; `NavHeader`/`LargeTitle`/`SectionLabel` → `header` role.
- Controls that today have **no** label gain one (a11y fix, not a copy change): Invoice qty steppers ("Decrease quantity"/"Increase quantity"), delete ("Remove item"), JobList add button, DocumentUpload scan buttons keep their visible titles as labels. Existing `accessibilityLabel`/`testID` props are preserved wherever present.
- Heading order: screen title (`header`) → section labels (`header`) → content; no skipped levels introduced.
- Dynamic states kept: offline banner (Banner warning strip, text unchanged), ABN-style live regions untouched (ABN kept as is), notes "Saving..." text kept.

### 3.2. Keyboard & Navigation
- Focus order follows render order; no navigation params, routes or entry points change. Dashboard keeps all four action buttons; JobList keeps all six filters; NewJob keeps Cancel + Schedule Job.
- TextField focus shows the 1.5px accent ring (package behaviour). Camera modal (DocumentUpload) keeps its existing `Modal` behaviour; no new overlays are introduced, so no new focus-trap obligations.
- No keyboard shortcuts added or removed.

### 3.3. Visual, Cognitive & Motor
- **Contrast:** migrated screens move from static `Colors` (e.g. `textDisabled #C4C2BC` chevrons, 10px badge text) to the audited palette: muted/canvas 6.20, subtle/fill 5.12, cta/canvas 6.08, white/cta 6.35, warnText/warnTint 5.78, dangerText/dangerTint 6.21, dark equivalents 6.01–8.48 (2026-11-28 measurements, enforced by `check:contrast` in the package). Status dots ≥3:1 and always paired with text; `neutralDot` exemption documented in ADR-0034.
- **Touch targets:** every interactive element ≥44×44. Old `AppButton size="small"` was 36px → `Button sm` 44px (fix). Old `SlideToConfirm` 56px → `SlideAction` 64px. Qty steppers 52px kept. Text actions get `hitSlop` via package Button/IconButton.
- **Type:** smallest text rises from 8–10px (GST tag, badge) to ≥12px (`micro`); body 14–16px; `allowFontScaling` on via `AppText`, display/hero capped 1.3. The GST promo tag becomes a `Pill` (12px+) instead of 8px text.
- **Dark mode:** the 7 screens render correctly in both schemes (new light+dark render tests). Keep-as-is screens remain light-only, exactly as today.
- **Reduced motion:** `SlideAction` (and any Switch/Chip animation) reads `useReducedMotion` from the package and snaps state; the old `SlideToConfirm` animated unconditionally (fix). `AppButton`'s scale-spring press animation is replaced by the package's opacity press (no motion dependency).
- **Error/state clarity:** no state is conveyed by colour alone; all status labels keep their exact words.

---

## 4. Verification Plan

Per batch (4a, 4b, 4c), fix or revert before moving on:
- [ ] `tradie-mate-app`: `npm run type-check`, `npm run lint` (0 errors), `npm test -- --runInBand`.
- [ ] `packages/ui-native`: `npm run type-check`, `npm test`, `npm run check:contrast` (must stay green; package is not edited).
- [ ] 4a: grep proves zero imports of `components/ds`, `src/theme`, deleted hook shims; `react-native bundle` (iOS, dev=false) resolves the package; Jest resolves it (suite passes).
- [ ] 4b: grep proves zero importers of deleted `ui/*` files before deletion; remaining `ui/*` files still have importers (kept).
- [ ] New/updated render tests: every migrated screen renders in **light and dark** without crash and with key labels present (7 screens); `DesignCatalogScreen` test still lists every component in both schemes (existing test, imports updated to the package).
- [ ] Board comparison: each migrated screen checked against its light/dark board (spacing, type scale, status dots, no filled badges); differences recorded in the report.
- [ ] **Not run in this environment (stated plainly in the report):** iOS/Android device builds, simulator visual checks, VoiceOver/TalkBack manual pass.

---

## 5. Human Sign-off
- **Decision:** `APPROVED`
- **Approver:** User (chat request, 2026-12-03: "check ADR-0038, and approve then execute please")
- **Date approved:** 2026-12-03
- **Notes / Attached conditions:** Execute batches 4a → 4b → 4c in order with per-batch verification; keep the 6 board-less screens untouched; do not edit `packages/ui-native`; no git commit.