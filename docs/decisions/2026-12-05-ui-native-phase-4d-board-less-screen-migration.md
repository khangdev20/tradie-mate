# ADR-0038-A1 (amendment): Migrate the 6 board-less app screens to `@tradiemate/ui-native` (spec Phase 4d)

## Metadata
- **Date created:** 2026-12-05
- **Status:** `STATUS: APPROVED` <!-- Valid values: PENDING_HUMAN_APPROVAL | APPROVED | REJECTED -->
- **Amends:** [ADR-0038 Phase 4a–4c screen migration (APPROVED)](2026-12-02-ui-native-phase-4-screen-migration.md). That ADR migrated the **7 board-matched** screens and, per the then-instruction, left these **6 board-less** screens as *"keep as is, decide later"* (§2.1 rows SyncHealth, ABN, Integrations, Profile, VoiceAgent, QuickJob). This amendment makes the "decide later" decision: migrate them now by the **same component-swap pattern** (4b/4c), **without inventing board layouts** (no board exists for any of the 6).
- **Scope of impact:** `tradie-mate-app` only — imports, the 6 screens' presentation, deletion of the 4 now-unused deprecated `ui/*` components, new/updated render tests. **No change** to `packages/ui-native` components, nor to any screen's logic, navigation, API, stores, i18n, copy or business rules. No new dependencies.
- **Related spec:** [`docs/specs/2026-12-02-ui-native-package.md`](../specs/2026-12-02-ui-native-package.md) §9–§10, Phase 4 (this completes the phase-4 cleanup: ADR-0038's deletion rule kept `AppButton`/`FormField`/`StatusBadge`/`EmptyState` only because these 6 screens still imported them).
- **Related decisions:** [ADR-0034](2026-12-02-ui-native-package-extraction.md), [ADR 2026-11-28 mobile UI component library](2026-11-28-mobile-ui-component-library.md) (**a11y audit + contrast measurements stay in force**), [ADR-0015 scope freeze](2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md) (no B1–B8 boundary crossed: no new package, provider, route or table; presentation-only inside the existing app), [ADR-0032 tab bar parity](2026-12-01-mobile-tab-bar-design-parity.md).
- **Design source:** `docs/design/design-rules.json` v2.2. **None of the 6 screens has a dedicated mobile board**; the migration therefore applies the design *language* (tokens, type scale, status dots, 44px targets, dark mode) to each screen's **existing structure**, and does not adopt any new layout.

---

## 1. Context & Problem to Solve

- ADR-0038 deferred these 6 screens because they have **no matching mobile board**. Verified again against `docs/design/`: `Profile.dc.html`/`ProfileWeb.dc.html` are the public customer-facing profile (not the app's Account & Plan screen); `SiteIntegrations.dc.html`/`SiteSettings.dc.html` are website boards; `Settings.dc.html` shows only a Xero row; there is no SyncHealth, ABN-activation, VoiceAgent or QuickJob board. This remains true today.
- The request is to migrate these 6 and then remove the 4 deprecated `ui/*` components. Verified against the code (2026-12-05):

  | Deprecated component | Importers today |
  |---|---|
  | `ui/AppButton` | SyncHealth, Integrations, Profile, VoiceAgent, QuickJob |
  | `ui/FormField` | ABN, QuickJob |
  | `ui/StatusBadge` | Integrations, Profile |
  | `ui/EmptyState` | SyncHealth, QuickJob |

  The importer set is **exactly these 6 screens** (grep over `src/` and `__tests__/`). `ui/AppCard`, `ui/SlideToConfirm`, `ui/IconButton` were already deleted in ADR-0038. So once these 6 are migrated, all four remaining `ui/*` files have **zero importers** and are deletable, finishing the ADR-0038 cleanup.
- Current import state: `ABNScreen` already imports `Button` from `@tradiemate/ui-native` (its ADR-0038 4a rewrite) and only `FormField` from `ui/`. The other 5 screens still use static `Colors`/`Typography`/`Spacing` and (ProfileScreen, SyncHealth via EmptyState) `MaterialCommunityIcons`.
- `packages/ui-native` already exports every component these screens need (`Button`, `TextField`, `StatusText`/`StatusDot`, `EmptyState`, `Icon`, `useTheme`/`makeStyles`, `useHaptics`). **No gap component and no package edit is required.** If any screen turns out to need a primitive the package genuinely lacks, I will stop and ask rather than edit the package.

---

## 2. Proposed approach — same pattern as ADR-0038 4b/4c, applied to 6 screens

**Component swap (1:1), identical to ADR-0038's mapping:**

| Old (`ui/*`) | New (`@tradiemate/ui-native`) | Prop mapping |
|---|---|---|
| `AppButton` | `Button` | `title`→`label`; `variant` primary→`primary`, secondary/outline→`secondary` (no `danger` variant; none of these 6 screens uses `danger`); `size` large→`lg`, medium→`md`, small→`sm` (now ≥44px); `loading`→`loading`, `disabled`→`disabled`, `onPress` unchanged |
| `FormField` | `TextField` | Same controlled props (`label`, `value`, `onChangeText`, `keyboardType`, `placeholder`, `hint`, `error`, `multiline` where used); visible label linked via `accessibilityLabel`, 1.5px focus ring, error live region |
| `StatusBadge` | `StatusText` (+`StatusDot`) | Filled pill → 7px dot + words. Tone map (label text unchanged): `success`→`positive`, `warning`→`warning`, `danger`→`danger`, `info`→`neutral`, `stone`→`neutral`, `cta`→`positive` |
| `EmptyState` (ui) | `EmptyState` (ds) | `description`→`message`, `iconName`→`icon` (IconName), `actionTitle`→`actionLabel`, `onActionPress` unchanged |

**Theme + icons (4c-style), migrated screens only:**
- Replace static `Colors`/`Spacing`/`Radius`/`Typography` with `useTheme()` tokens via `makeStyles`, so each screen renders in **both light and dark**.
- Replace `MaterialCommunityIcons` with the package `Icon` **only where an equivalent name exists**. EmptyState icon mapping: SyncHealth `cloud-check-outline`→`sync`; QuickJob `lightning-bolt`→`briefcase`. Any MCI name with no package equivalent **stays MCI** and is listed in the report (same rule as ADR-0038 §2.2).

**Structure is preserved.** Because there is no board, no layout is redesigned: each screen keeps its current sections, controls, order, handlers, navigation params, copy and i18n keys. Only the visual language changes. This is deliberately narrower than board-matching; it is a token/primitive refresh, not a redesign.

### 2.1 Per-screen table (the approval surface)

| Screen | Old `ui/*` used | Replacement | Notes / risk |
|---|---|---|---|
| **SyncHealthScreen** (`settings/`) | `AppButton`, `EmptyState` | `Button`, ds `EmptyState` (icon `cloud-check-outline`→`sync`), `useTheme` tokens | Low. Keeps sync-status list, retry/force-sync handlers, store reads |
| **ABNScreen** (`auth/`) | `FormField` (already uses ds `Button`) | `TextField`; `useTheme` tokens; MCI icons kept if no equivalent | Low–medium (748-line screen). ABN lookup/activation logic, live regions and copy unchanged |
| **IntegrationsScreen** (`integrations/`) | `AppButton`, `StatusBadge` | `Button`, `StatusText` (success→positive, stone→neutral), `useTheme` tokens | Low. Xero connect/disconnect handlers unchanged |
| **ProfileScreen** (`profile/`, Account & Plan) | `StatusBadge`, `AppButton` | `StatusText` (ACTIVE→positive, TRIALING→neutral, PAST_DUE→warning, CANCELED→danger, default→neutral), `Button`, `Icon`/MCI, `useTheme` tokens | Medium (516 lines). Plan list, upgrade/downgrade and current-plan logic unchanged |
| **VoiceAgentScreen** (`voice-agent/`) | `AppButton` | `Button`, `useTheme` tokens | Low. Save-settings handler + loading state unchanged |
| **QuickJobScreen** (`jobs/`) | `FormField`, `AppButton`, `EmptyState` | `TextField`, `Button`, ds `EmptyState` (icon `lightning-bolt`→`briefcase`), `useTheme` tokens | Low–medium. Quick-create fields, submit handler and entitlement/offline logic unchanged |

**Deletion rule:** after the 6 screens compile and pass, grep must show **zero** importers of `ui/AppButton`, `ui/FormField`, `ui/StatusBadge`, `ui/EmptyState`; then delete those 4 files. `ui/EmptyState` imports `ui/AppButton`, so delete EmptyState first or together. No other `ui/*` files remain.

### 2.2 Alternatives considered
- **Invent board layouts for the 6.** Rejected: no approved boards exist; this would be unapproved UI invention (ADR-0015 §4/§5) and is explicitly not what the task asks ("match the design boards" where they exist; these have none, so apply the design language to the existing structure).
- **Edit `packages/ui-native` to fit a screen.** Rejected (ADR-0038 Option C; task constraint). If a component is genuinely wrong for all screens I will stop and ask.
- **Leave the 6 as is.** Rejected: that keeps two component sets and blocks removing the 4 deprecated `ui/*` files, which is the point of the task.

---

## 3. Pre-Decision Human Accessibility & UX Audit

The 2026-11-28 audit stays in force; this change **improves** conformance on these 6 screens and leaves every other screen unchanged.

### 3.1 Semantics & Screen Reader
- `Button` → `button` role + `disabled`/`busy`; `TextField` → visible label linked via `accessibilityLabel`, error in a polite live region; `StatusText` → coloured dot **always paired with its text label** (no colour-only state; labels are byte-identical to the old badge); `EmptyState` title is `bodyStrong` text with an optional labelled action `Button`.
- Existing `accessibilityLabel`/`testID` props on these screens are preserved. ABN's existing live regions and status copy are untouched.
- Heading/section order within each screen is unchanged (no sections added or reordered).

### 3.2 Keyboard & Navigation
- No navigation params, routes or entry points change. Focus order follows the unchanged render order. `TextField` shows the 1.5px accent focus ring (package behaviour).

### 3.3 Visual, Cognitive & Motor
- **Contrast/dark mode:** screens move from static `Colors` to the audited palette via `useTheme()`, so both schemes meet the ADR-0034 contrast measurements (enforced by the package's `check:contrast`, which this change does not touch). These 6 screens gain dark mode.
- **Touch targets:** every interactive element ≥44×44. Old `AppButton size="small"` (36px) → `Button sm` (44px) is a fix; `medium`→`md` and `large`→`lg` keep/raise height.
- **Type:** smallest text rises from the 10–11px of the old badge/field label to the package's ≥12px scale; `allowFontScaling` is on via `AppText`.
- **Reduced motion:** `AppButton`'s scale-spring press animation is replaced by the package `Button`'s opacity press (no unconditional motion).
- **No state is conveyed by colour alone;** all status labels keep their exact words.

---

## 4. Verification Plan
- [ ] `tradie-mate-app`: `npm run type-check`, `npm run lint` (0 errors), `npm test -- --runInBand`.
- [ ] `packages/ui-native`: `npm run type-check`, `npm test`, `npm run check:contrast` must stay green (package not edited).
- [ ] Grep proves zero importers of the 4 deprecated `ui/*` files **before** deleting them; after deletion grep proves `src/components/ui/` is empty / those files gone.
- [ ] New render tests: each of the 6 screens renders in **light and dark** without crashing, with key labels/roles present (added to / alongside `__tests__/screens/migration/migratedScreens.test.tsx`). Existing tests unchanged in behaviour.
- [ ] Report records: screens migrated, components removed, MCI icons kept (no package equivalent), and the simulator checks the human must still do.
- [ ] **Not runnable in this environment (stated plainly in the report):** iOS/Android device/simulator builds, visual checks, VoiceOver/TalkBack manual pass.

---

## 5. Human Sign-off
- **Decision:** `APPROVED`
- **Approver:** User (chat request, 2026-12-05: "APPROVED")
- **Date approved:** 2026-12-05
- **Notes / Attached conditions:** Migrate the 6 board-less screens by the ADR-0038 4b/4c component-swap pattern (no invented layouts); do not edit `packages/ui-native`; delete the 4 deprecated `ui/*` files once they have zero importers; add light+dark render tests per screen.
