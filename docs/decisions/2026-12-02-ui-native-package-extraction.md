# ADR-0034: Extract the mobile design system into `packages/ui-native` (Phases 1–2)

## Metadata
- **Date created:** 2026-12-02
- **Status:** `STATUS: APPROVED` <!-- Valid values: PENDING_HUMAN_APPROVAL | APPROVED | REJECTED -->
- **Scope of impact:** `packages/ui-native` (new shared package), `tradie-mate-app` (Metro/Jest/tsconfig wiring, re-export shims, moved files), `eslint.config.boundaries.mjs`. No screen, navigation, API, store or i18n changes. No runtime behaviour change.
- **Related spec:** [`docs/specs/2026-12-02-ui-native-package.md`](../specs/2026-12-02-ui-native-package.md) (Phases 1–2 only; Phase 3 gap components explicitly deferred)
- **Related decisions:** [ADR 2026-11-28 mobile UI component library](2026-11-28-mobile-ui-component-library.md) (**partly superseded** — component location moves from `tradie-mate-app/src/components/ds/` + `src/theme/` to `packages/ui-native`; its design rules, a11y audit and contrast measurements remain in force), [ADR-0015 scope freeze](2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md) (§5/B1: this ADR is the scope approval for the new shared package), [ADR-0006 boundaries](2026-11-28-business-website-service-architecture.md) (lint boundary extension), [ADR-0032 tab bar parity](2026-12-01-mobile-tab-bar-design-parity.md).
- **Design source:** `docs/design/design-rules.json` v2.2 and the 35 light/dark mobile board pairs in `docs/design/*.dc.html`.

---

## 1. Context & Problem to Solve

- The mobile design system approved on 2026-11-28 lives inside the app: 37 component files in `tradie-mate-app/src/components/ds/` (55 named exports), `src/theme/` (`palette.ts`, `tokens.ts`, `ThemeProvider.tsx`) and `src/hooks/useReducedMotion.ts`. It is presentational, themed (light + dark), and covered by one test file (`__tests__/components/ds/designSystem.test.tsx`).
- The spec (`docs/specs/2026-12-02-ui-native-package.md`) requires one home, one test suite and one set of rules for these components, so a second mobile surface could reuse them and the ADR-0006 lint boundary can keep app code out of UI code.
- `@tradiemate/ui` is a web package (`react-dom` peer, Tailwind/CSS tokens). React Native cannot consume it; the 2026-11-28 ADR already records this.
- Verified facts that shape the decision (checked against the code, not assumed):
  - Every screen imports components through the barrel `../../components/ds` **except 28 deep imports** of 5 files: `AppText` (9), `Button` (9), `TextField` (6), `IconButton` (2), `Icon` (2). All theme imports go through the `../../theme` barrel.
  - 7 ds components import `../../hooks/useHaptics` (a thin wrapper over `react-native-haptic-feedback`, no app code). Screens (`JobDetailScreen`, `PaymentScreen`, `InvoiceScreen`) and deprecated `components/ui/*` also import `useHaptics` and/or `useReducedMotion` directly.
  - ds/theme code imports **no** `react-native-reanimated` and **no** `react-native-gesture-handler` (animation uses RN `Animated`/`LayoutAnimation`/`PanResponder`). It does import `react-native-svg` and `react-native-safe-area-context`.
  - The app is **not** in the root npm workspaces; it has its own `package-lock.json` and CI job (`npm ci` inside `tradie-mate-app`).
  - Metro is 0.84.4; the app Jest preset is `@react-native/jest-preset`; existing tests use `react-test-renderer` (no `@testing-library/react-native` installed today).

This ADR covers spec Phases 1–2 only: scaffold, wiring, move unchanged, re-export shims, lint boundary, and the test/contrast suite. Spec §7 gap components (`JobCard`, `ContactBar`, `StarRating`, `Toast`, …), screen migration to direct imports (Phase 4), and shared web/native tokens (Phase 5) are **out of scope**.

---

## 2. Proposed Options & Trade-offs

### D1. New package `packages/ui-native` (chosen) vs adding RN code to `packages/ui`
- **Chosen:** `packages/ui-native`, name `@tradiemate/ui-native`, `private: true`, in the existing `packages/*` workspace glob.
- **Why not `packages/ui`:** mixing `react-native` and `react-dom` into one peer set forces every web consumer to resolve RN and breaks the web build; the two packages have different compilers (Metro/Babel vs tsc+Tailwind). Spec §2 and the 2026-11-28 ADR agree.
- **Scope freeze:** this is a B1 expansion (7th shared package). This ADR is the §5 scope approval. No new external service or provider is introduced — every dependency already exists in the app (B2 untouched).

### D2. Source distribution, no `dist` (chosen)
- `main`, `types` and `react-native` fields all point to `src/index.ts`. No build step; `type-check` runs `tsc --noEmit`. Metro/Babel compiles the source in the app; the package's own Jest transforms it with `@react-native/babel-preset`.
- **Why:** RN needs Babel/Metro handling of JSX, `react-native` imports and platform files; a `tsc → dist` step (the other packages' pattern) would ship code Metro must re-transform anyway and creates stale-`dist` drift. Spec §3 recommends source.
- **Trade-off:** consumers must configure their bundler to transform the package (done here for Metro and Jest). Acceptable: the only consumer is the app.

### D3. Consumption: `file:../packages/ui-native` link (chosen) vs adding the app to root workspaces
- **Chosen:** add `"@tradiemate/ui-native": "file:../packages/ui-native"` to `tradie-mate-app` dependencies. npm creates a symlink in the app's `node_modules`; the package declares **peer dependencies only**, so React/RN resolve from the app's single copy.
- **Alternative considered (spec's recommendation): add `tradie-mate-app` to the root workspaces.** Rejected for blast radius: the root lockfile and every CI job (api, web, business) would absorb the full RN dependency tree; hoisting could shift versions of shared deps (e.g. React 19.2.4 web vs 19.2.3 app) and break the "app baseline must not change" requirement; the app's standalone lockfile/CI job would need rework. The spec's stated goal for workspaces — *a single React copy* — is achieved with the `file:` link plus the wiring below, because the package has no dependencies of its own.
- **Single-copy guarantees:**
  - Metro: `watchFolders` += the package's real path; `resolver.nodeModulesPaths` = `[app/node_modules]`; `resolver.disableHierarchicalLookup: true` so package files resolve React/RN from the app's `node_modules`, never the root copy installed for package tests.
  - App Jest: `moduleNameMapper` pins `react`, `react-native`, `react-native-svg`, `react-native-safe-area-context`, `react-native-haptic-feedback` to `<rootDir>/node_modules/...` (Jest resolves from the file's real path, which would otherwise find the root copies). `transformIgnorePatterns` gains a `@tradiemate/ui-native` exception.
  - TypeScript: relies on the workspace-style link (`types: src/index.ts`); no `paths` entry needed. Verified by `tsc --noEmit`.
- **Risk & mitigation:** Metro historically dislikes symlinks. Mitigation: verify resolution with a real `react-native bundle` run during implementation; if the symlinked entry fails to resolve, add `resolver.extraNodeModules: { '@tradiemate/ui-native': <real path> }` (same wiring family, no distribution change). The app's own Jest resolves symlinks via realpath and is unaffected.
- **Lockfiles:** the app lockfile gains one `file:` entry; the root lockfile gains the package's devDependencies (RN test toolchain at root, inert for api/web). No committed changes beyond what `npm install` writes; **no git commit will be made** (per instruction).

### D4. Move unchanged, mirroring the app's folder structure (chosen) vs spec §4 regrouping now
- **Chosen:** inside the package keep `src/theme/`, `src/components/ds/`, `src/hooks/useReducedMotion.ts` exactly as they are in the app, byte-for-byte. Their relative imports (`../../theme`, `../../hooks/useReducedMotion`, `../../hooks/useHaptics`) then resolve inside the package with **zero file edits**.
- `src/hooks/useHaptics.ts` moves too (D5). The public entry `src/index.ts` re-exports `./theme`, `./components/ds` and the two hooks — named exports only, one public entry.
- **Why not regroup into `foundation/`, `layout/`, `input/`, … (spec §4) now:** the spec itself calls the grouping "for navigation only", and Phase 2 requires "keep the file contents unchanged". Regrouping would rewrite every relative import and every test path, turning a mechanical move into a refactor and risking the app baseline. Regrouping can happen in a later phase without API change (consumers import the root only).
- **Trade-off:** package layout differs from spec §4's illustrative tree until a later phase; recorded here so the deviation is explicit and approved.

### D5. `useHaptics` moves with the components; app keeps hook shims
- 7 ds components import `useHaptics`; the package cannot import app code (boundary), and changing components to accept haptics via props would violate "unchanged". The hook is a 30-line wrapper over `react-native-haptic-feedback` with no app imports, so it moves to `packages/ui-native/src/hooks/useHaptics.ts` and is exported from the root.
- Because screens and deprecated `components/ui/*` import the hooks directly, the app keeps **re-export shims** at `src/hooks/useReducedMotion.ts` and `src/hooks/useHaptics.ts`.

### D6. Peer dependencies verified against the code
- `react` (^19.2.0), `react-native` (^0.85.3), `react-native-svg` (^15.15.5), `react-native-safe-area-context` (^5.5.2), `react-native-haptic-feedback` (^2.0.0).
- Spec §3's candidate list included `react-native-reanimated` and `react-native-gesture-handler`; **neither is imported** by any ds/theme/hook file, so they are excluded (the spec says to confirm each against the code during extraction).
- Package devDependencies (installed at root for the package's own checks): `typescript`, `@types/react`, `@types/jest`, `jest`, `babel-jest`, `@babel/core`, `@react-native/babel-preset`, `@react-native/jest-preset`, `@react-native/typescript-config` (all pinned to the app's versions: RN 0.85.3, Jest 29), `react`/`react-native`/`react-test-renderer` (exact app versions for test parity), `@testing-library/react-native`, plus `react-native-svg`, `react-native-safe-area-context`, `react-native-haptic-feedback` so its Jest can resolve them.

### D7. Migration: re-export shims, no screen changes
- App barrels become shims: `src/components/ds/index.ts` and `src/theme/index.ts` → `export * from '@tradiemate/ui-native'`.
- **Five per-file shims** are additionally required because of the 28 deep imports found in screens/app: `src/components/ds/{AppText,Button,TextField,IconButton,Icon}.ts` → `export * from '@tradiemate/ui-native'`. Without them the move would break `RootNavigator`, `App`, `LoginScreen`, `ResetPasswordScreen`, etc., violating "no screen changes".
- Hook shims per D5. All shims carry a one-line marker noting they are temporary (spec Phase 4 removes them after screens import the package directly).
- `src/components/ui/*` stays deprecated and untouched. `DesignCatalogScreen` stays in the app (needs the dev menu) and keeps importing the barrel; it must render every component in both schemes.
- The moved files keep their existing overridable default strings (`totalLabel = 'Total'`, `addLabel = 'Add photo'`, NumberPad `Delete`, OtpInput progress label). Spec §8.9 permits fixed accessibility strings that are overridable by prop; no new user-facing copy is introduced.

### D8. Lint boundary (ADR-0006 extension)
- New block in `eslint.config.boundaries.mjs`: `packages/ui-native/src/**/*.{ts,tsx}` must not import `tradie-mate-app`, `tradie-mate-api`, `tradie-mate-business`, `tradie-mate-web`, `@tradiemate/ui`, `@tradiemate/business-*`, `tradiemate-backend` or `@/**`. Mirrors the existing `packages/ui` block.

### D9. Verification suite (new, in the package)
- **Per component** (`__tests__/`, one file per component): light + dark render, role/label/state assertions, ≥44px touch targets where interactive, reduced-motion behaviour for the animated ones (Switch, ExpandableOption, SlideAction, TapToPayStatus), required `accessibilityLabel` on IconButton/Fab enforced by types.
- **Palette test:** loads `docs/design/design-rules.json` and asserts every light/dark palette value against its `colors.core` key (including the `darkMode` mapping rules: tints → `darkFill`, dots → `darkDanger`/`darkMuted`, chart bars, etc.). Fails on drift.
- **Web parity test:** shared keys against `packages/ui/src/tokens.ts` — canvas (`base`↔`bg`), ink (`textPrimary`↔`text`), muted/subtle, CTA (`cta`↔`accent`), `onCta`↔`onAccent`, warning (`warningText`↔`warnText`), danger (`danger`↔`dangerDot`, `dangerPale`↔`dangerTint`), `ctaDark`↔`ctaTintText`, `border`↔`hairline`. Test-only relative import; **not** a `src` import, so the D8 boundary holds. (Web `warning: #B26F12` is a legacy value; parity uses `warningText`, which both sides share.)
- **Contrast script** (`scripts/check-contrast.mjs`, `npm run check:contrast`): WCAG 2.x ratios for every text pair (≥4.5) and meaning-carrying non-text pair (≥3) in **both** palettes, extending the pairs already guarded in the app test. Documented exemptions: `neutralDot` (2.79:1 — decorative, always paired with a text label, per the 2026-11-28 ADR), hairlines/dividers (decorative, not essential boundaries), inactive `chartBar` (data conveyed by labels + the active `cta` bar). Exemptions are listed in the script with reasons, not silently skipped.
- **Existing app suite stays** and must pass unchanged (it exercises the shims end-to-end, including `DesignCatalogScreen` in light + dark).
- **Board parity:** catalog output compared against the matching `docs/design/*.dc.html` boards (light + dark); any component that differs is reported, not silently "fixed" (fixes would need their own approval).

### Alternatives not chosen
- **Rewrite components into the spec §4 folder tree during the move:** rejected (D4) — violates "unchanged", multiplies risk for zero behaviour gain.
- **Keep components in the app and only add tests:** rejected — fails the spec's purpose (one home, reusable, boundary-enforced).
- **Publish/build to `dist`:** rejected (D2).

---

## 3. Pre-Decision Human Accessibility & UX Audit

**No visual or interaction change is proposed.** Files move byte-identical; shims preserve every import path; the rendered tree, props, roles and styles are unchanged. The full audit in the [2026-11-28 ADR §3](2026-11-28-mobile-ui-component-library.md) therefore carries over unchanged. Summary of what remains guaranteed, and what this change adds:

### 3.1. Semantics & Screen Reader
- Carried over: correct `accessibilityRole` on every interactive element (`button`, `switch`, `checkbox`, `tab`/`tablist`, `adjustable`, `header`, `alert`); `accessibilityState` (`selected`, `checked`, `expanded`, `disabled`, `busy`); required `accessibilityLabel` on `IconButton`/`Fab` (type-enforced); decorative icons hidden; `SlideAction` `activate` accessibility action; `StatusText` always text + dot (colour never the only channel); `Banner` danger = `alert` + polite live region; `OtpInput` progress announcement; `BarChart` summarising label.
- Added: per-component tests now **assert** these roles/labels/states in both schemes (today only 6 controls are asserted), so a regression in the package fails CI instead of shipping.

### 3.2. Keyboard & Navigation
- Carried over: focus order follows render order; visible labels linked to inputs; 1.5px `cta` focus border on TextField; labelled NumberPad delete key; empty keys hidden; no modals/overlays in the moved set, so no focus trap required.
- No navigation or screen change; `DesignCatalogScreen` remains reachable from the dev menu exactly as today.

### 3.3. Visual, Cognitive & Motor
- **Contrast:** unchanged palettes; the measured AA pairs from the 2026-11-28 ADR (muted/canvas 6.20, subtle/fill 5.12, cta/canvas 6.08, white/cta 6.35, warnText/warnTint 5.78, dangerText/dangerTint 6.21, ctaTintText/ctaTint 10.39, darkMuted/darkFill 6.01, darkGreen/darkCanvas 8.48, darkDanger/darkFill 6.44; non-text warnDot 3.56, dangerDot 4.20) are now enforced by an automated script in **both** palettes, with the `neutralDot` exemption documented.
- **Touch targets:** ≥44×44 preserved (button 56/52/44, Fab 56, number key 60, SlideAction 64, `hitSlop` on text actions); asserted in tests.
- **Font scaling:** `allowFontScaling` on, display/hero capped at 1.3 — unchanged; no hard-coded colour/radius/size/font is introduced (everything stays on `useTheme()` tokens; the palette/tokens files move verbatim).
- **Reduced motion:** `useReducedMotion` moves unchanged; Switch, ExpandableOption, SlideAction and TapToPayStatus keep snapping state when Reduce Motion is on; new tests cover this per component.
- **Dark mode:** both palettes move verbatim; every component gets a dark render test (today only the catalog is dark-tested).

---

## 4. Verification Plan

- [x] `packages/ui-native`: `npm run type-check` (tsc --noEmit) and `npm test` (Jest, coverage on `src/`) pass. 43 suites / 373 tests; most components at 100% statement coverage.
- [x] `packages/ui-native`: `npm run check:contrast` passes for both palettes; palette test against `design-rules.json` and web-parity test pass. Documented exemption added: dark `accent`/`bg` = 2.95:1 (primary-button fill mandated by design-rules; white label 6.35:1 identifies the control).
- [x] `tradie-mate-app`: `npm run type-check`, `npm run lint` (0 errors, 39 warnings — identical to baseline), `npm test -- --runInBand` (11 suites / 76 tests — identical to baseline).
- [x] Boundary lint: `npx eslint -c eslint.config.boundaries.mjs "packages/ui-native/src/**/*.{ts,tsx}"` passes; a deliberate violating import is rejected (sanity check).
- [x] Metro resolution proven with a real bundle build (`react-native bundle`, iOS platform, dev=false) — no duplicate React, no unresolved module. The `file:` symlink resolves with watchFolders + nodeModulesPaths + disableHierarchicalLookup; no `extraNodeModules` fallback needed.
- [x] `DesignCatalogScreen` renders in light and dark (app Jest). Catalog covers every component except `Screen`/`ScreenFooter` (pre-existing gap; adding them would change a screen, which is out of scope). Board-by-board comparison done; differences recorded in the session report.
- [ ] Manual device check with VoiceOver/TalkBack via the catalog (follow-up, as in the 2026-11-28 ADR; not claimable from this environment).
- [x] No git commit is made (explicit instruction).

### Implementation notes (deviations discovered during extraction)
- The package's Jest pins `react`/`react-test-renderer` to **19.2.3** (the app's version; RN 0.85.3's renderer requires an exact match) and maps them (plus their `package.json` subpaths) so RNTL's peer-version check and the RN renderer see one consistent pair, while the root keeps React 19.2.7 for web.
- Moved files are byte-identical to the pre-move working tree. `TextField.tsx` differs from HEAD only by pre-existing uncommitted sign-in work (`trailing` prop), which was preserved.
- Pre-existing hard-coded constants inside components (Button heights, Switch/SlideAction geometry, Fab shadow colour, etc.) were kept unchanged per the "move unchanged" instruction; tokenising them is a later-phase change.

---

## 5. Human Sign-off
- **Decision:** `APPROVED`
- **Approver:** Khang Vo (repo owner)
- **Date approved:** 2026-12-02
- **Notes / Attached conditions:** Approved in chat ("Approve, implement Phases 1–2"). Scope limited to spec Phases 1–2: scaffold, wiring, unchanged move, re-export shims, lint boundary, tests. No gap components, no screen/navigation/API/store/i18n changes, no git commit.