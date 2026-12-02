# React Native UI package: `@tradiemate/ui-native`

Status: DRAFT (needs an ADR and human approval before any code moves)
Date: 2026-12-02
Scope: a shared React Native component library in `packages/`, built from the mobile design boards
Sources: `docs/design/*.dc.html` (35 light and 35 dark mobile boards), `docs/design/design-rules.json` (v2.2),
`tradie-mate-app/src/components/ds/` and `src/theme/` (the current in-app implementation),
`docs/decisions/2026-11-28-mobile-ui-component-library.md`

## 1. Purpose

Move the mobile design system out of `tradie-mate-app` into `packages/`, so it has one home, one test suite, and one set of rules. The package contains only presentational components that follow the design boards, in light and dark.

This spec defines: what the package is, what it contains, how it is consumed, what each component must do, and how to prove it matches the design. It does not define screens, navigation, API calls or business logic.

## 2. Why a new package, and not `@tradiemate/ui`

- `@tradiemate/ui` is a web package: `react-dom` peer dependency, Tailwind classes, CSS tokens. React Native cannot use it. The 2026-11-28 ADR already records this.
- The mobile design system already exists inside the app: 37 components in `src/components/ds/`, plus `ThemeProvider`, `palette.ts` and `tokens.ts` in `src/theme/`. It is presentational, themed, and covered by the app's tests.
- Extracting it gives the business apps and any second mobile surface one source, and lets the lint boundary (ADR-0006) keep apps out of UI code.

Decision needed in the ADR: create `packages/ui-native` (recommended) rather than adding RN code to `packages/ui`. Mixing the two would force `react-native` and `react-dom` into one peer dependency set and break the web build.

## 3. Package identity and consumption

| Item | Value |
|---|---|
| Directory | `packages/ui-native` |
| Name | `@tradiemate/ui-native` |
| Entry | `src/index.ts` (TypeScript source). Fields: `main`, `types`, `react-native` all point to `src/index.ts` |
| Build | None. Metro compiles the source. `type-check` script runs `tsc --noEmit` |
| Peer dependencies | `react`, `react-native`, `react-native-svg`, `react-native-reanimated`, `react-native-gesture-handler`, `react-native-safe-area-context` (confirm each against the code during extraction) |
| Dev dependencies | `typescript`, `@types/react`, `@testing-library/react-native`, `jest`, `react-test-renderer` |

Why source and not `dist`: the other packages build with `tsc` to `dist`, but React Native needs Babel and Metro to handle JSX, `react-native` imports and platform files. Shipping source avoids a second build step and stale `dist` problems.

Wiring in `tradie-mate-app` (the app is not in the root npm workspaces and has its own lockfile):
- Metro: add the package folder to `watchFolders` and the app `node_modules` to `resolver.nodeModulesPaths`, and set `resolver.disableHierarchicalLookup` if duplicate React copies appear.
- Install: either add `tradie-mate-app` to the root workspaces, or depend on `file:../packages/ui-native`. The ADR must pick one. Recommendation: workspace, so there is a single React copy.
- TypeScript: add a `paths` entry or rely on the workspace link.
- Jest: add the package to `transformIgnorePatterns` exceptions so Babel transforms it.

## 4. Package layout

```
packages/ui-native/
  package.json
  tsconfig.json
  jest.config.js
  src/
    index.ts                 public API (named exports only)
    theme/                   ThemeProvider, useTheme, makeStyles, palette, tokens
    icons/                   Icon, ICON_NAMES, path data
    foundation/              AppText, Icon, Pill, Avatar, Status
    layout/                  Screen, Section, ListGroup, Divider, Card
    navigation/              NavHeader, LargeTitle, BottomTabBar
    actions/                 Button, IconButton, Fab, SlideAction
    input/                   TextField, PhoneField, FieldRow, AmountField, OtpInput, NumberPad,
                             Switch, SwitchRow, Chip, ChipGroup, SegmentedControl, DayPicker,
                             SelectableRow, ExpandableOption, PhotoStrip, SignaturePad
    money/                   LineItem, AmountSummary, KeyValue, HeroValue, StatStrip, BarChart
    feedback/                Banner, EmptyState, ProgressSegments, InboxItem, TapToPayStatus
    decor/                   ChatBubble, ScanFrame
    testing/                 render helpers (withTheme), a11y assertions
  __tests__/                 one test file per component
```

The folder grouping is for navigation only. Consumers import from the package root.

## 5. Theme and tokens

- Palette: `palette.ts` holds `light` and `dark` objects with the semantic keys the app uses today (`bg`, `surface`, `fill`, `fillButton`, `fillSoft`, `text`, `textMuted`, `textSubtle`, `hairline`, `accent`, `onAccent`, `accentText`, status dots and tints, chart colours, `inverse`, `fab*`, `avatar*`).
- Source of truth: `docs/design/design-rules.json` v2.2. A test must load that file and fail if a palette value drifts.
- Tokens: type scale (display 48 down to micro 12), radius (segment 10, control 12, card 16, bubble 18, panel 20, pill), space (xxs 2 to xxl 32), size (touch 44, button 56/52/44, fab 56, row 60/72, tab bar 60, header 56, screen padding 24).
- `ThemeProvider` follows the system scheme by default and can be forced to `light` or `dark`. With no provider, components render in light so tests and previews work.
- `makeStyles(theme => styles)` caches one `StyleSheet` per scheme.
- No component may hard-code a colour, radius, font size or spacing. Everything comes from `useTheme()`.
- Font: Inter is the design font. Until it is bundled, components use the platform font. Switching must need no component change (font family lives in one token).
- Relation to web: `packages/ui/src/tokens.ts` holds the web values (forest green CTA `#2E6B45`, same canvas and ink). Add a parity test that checks the shared keys match (canvas, ink, CTA, warning, danger). Sharing one tokens file between web and native is a later step, not part of this spec.

## 6. Component catalogue

Every component is presentational. Props are listed in short form. "A11y" gives the required role or state. Strings always come in as props.

### 6.1 Foundation

| Component | Props | A11y and notes |
|---|---|---|
| `AppText` | `variant` (type scale key), `tone`, `weight` (400/500/600), `align`, `tabular` | Only text primitive. `allowFontScaling` on. `maxFontSizeMultiplier` 1.3 for display and hero |
| `Icon` | `name` (typed `IconName`), `size`, `color`, `strokeWidth` | Decorative by default, hidden from screen readers. 1.75 stroke, 24px grid |
| `Pill` | `label` | Static label |
| `Avatar` | `name`, `size` 44/52/64, `tone` soft/strong | Initials from `name`. Label is the name |
| `StatusDot`, `StatusText` | `tone`, `hollow`, `label`, `emphasis`, `size` | Text always accompanies the dot. Colour is never the only signal |

### 6.2 Layout and navigation

| Component | Props | A11y and notes |
|---|---|---|
| `Screen` | `header`, `footer`, `scroll`, `padded`, `insetTop`, `contentStyle` | Applies safe-area insets, 24px padding |
| `Card` | `tone`, `padding` sm/md/lg, `onPress`, `accessibilityLabel/Hint` | Pressable only when `onPress` is set |
| `SectionLabel`, `ListGroup`, `Divider` | `label`, `actionLabel`, `onActionPress`, `meta`, `topDivider` | Section label has `header` role |
| `NavHeader` | `title`, `leading` back/close/none, `onLeadingPress`, `actionLabel`, `onActionPress`, `right`, `divider` | Title has `header` role. Leading button is labelled |
| `LargeTitle` | `title`, `eyebrow`, `subtitle`, `eyebrowRight`, `right` | `header` role |
| `BottomTabBar` | `items`, `activeKey`, `onSelect` | `tablist` and `tab` roles, `selected` state, 60px tall plus inset |

### 6.3 Actions

| Component | Props | A11y and notes |
|---|---|---|
| `Button` | `label`, `onPress`, `variant`, `size`, `icon`, `fullWidth`, `loading`, `disabled`, `role` | 56/52/44 high. `busy` and `disabled` states. Loading keeps width |
| `IconButton` | `icon`, `accessibilityLabel` (required), `appearance`, `onPress` | 44 touch target, enforced by types |
| `Fab` | `accessibilityLabel` (required), `icon`, `floating` | 56px |
| `SlideAction` | `label`, `onComplete`, `disabled`, `accessibilityHint` | `adjustable` role plus an `activate` action, so a screen reader user can double-tap. Reduced motion: no animation |

### 6.4 Lists and display

| Component | Props | A11y and notes |
|---|---|---|
| `ListRow` | `title`, `subtitle`, `subtitleTone`, `leading`, `value`, `valueTone`, `valueCaption`, `trailing`, `chevron`, `onPress`, `size`, `emphasis`, `divider` | Row is one accessible element with a combined label |
| `FieldRow` | `label`, `value`, `placeholder`, `valueTone`, `large`, `note`, `highlight`, `onPress`, `children` | Read or edit row |
| `InboxItem` | `title`, `body`, `time`, `unread`, `actions`, `divider` | Unread is announced in text, not only by a dot |
| `StatStrip` | `items`, `order` | Equal columns |
| `PhotoStrip` | `photos`, `onAdd`, `onPhotoPress`, `addLabel` | Each tile labelled |

### 6.5 Inputs

| Component | Props | A11y and notes |
|---|---|---|
| `TextField` | `label`, `hint`, `error`, `leadingIcon`, `prefix`, `trailing`, plus `TextInput` props | Visible label linked by `accessibilityLabel`. 1.5px focus border. Error uses live region |
| `PhoneField` | `countryCode`, `onCountryPress`, plus `TextField` props | +61 default |
| `AmountField` | `value`, `onChangeText`, `accessibilityLabel`, `caption`, `placeholder` | Large number entry. Numeric keypad |
| `OtpInput`, `NumberPad` | `value`, `length`, `error`; `onDigit`, `onDelete`, `extraKey` | Reads "Code, entered 4 of 6 digits". Delete key labelled. Empty keys hidden |
| `Switch`, `SwitchRow` | `value`, `onValueChange`, `title`, `subtitle`, `disabled` | `switch` role. Reduced motion respected |
| `Chip`, `ChipGroup` | `label`, `selected`, `onPress`, `role`; `options`, `value`, `onChange` | `selected` state. Group is a `radiogroup` |
| `SegmentedControl` | `options`, `value`, `onChange`, `accessibilityLabel` | `tablist` semantics |
| `DayPicker` | `value` (7 booleans), `onChange` | Each day a `checkbox` with the full day name |
| `SelectableRow` | `title`, `subtitle`, `selected`, `onToggle`, `avatar` | `checkbox` role |
| `ExpandableOption` | `title`, `subtitle`, `icon`, `expanded`, `onToggle`, `children` | `expanded` state. Reduced motion respected |
| `SignaturePad` | `onChange(strokes)`, `signerName`, `hint` | Returns stroke paths, not an image. Provides a clear action. Keyboard alternative: a typed-name fallback is a product decision (see section 12) |

### 6.6 Money and charts

| Component | Props | Notes |
|---|---|---|
| `LineItem` | `name`, `detail`, `amount`, `onPress`, `divider` | Amount is a pre-formatted string |
| `AmountSummary` | `lines`, `totalLabel`, `total`, `note` | GST line is just another line. The package never calculates tax |
| `KeyValue` | `label`, `value`, `valueTone`, `strong`, `divider` | |
| `HeroValue` | `label`, `value`, `suffix`, `delta`, `deltaTone`, `size`, `labelRight` | Display 48 or hero 40 |
| `BarChart` | `values`, `labels`, `highlightIndex`, `accessibilityLabel`, `height` | Label summarises the data and the highlighted bar |

The package formats nothing. Dates, currency and GST are formatted by the app (or `@tradiemate/domain`) and passed in as strings.

### 6.7 Feedback and decor

| Component | Props | A11y and notes |
|---|---|---|
| `Banner` | `title`, `message`, `tone`, `icon`, `dot`, `trailingText`, `onPress`, `layout` card/strip | Danger tone uses `alert` role and a polite live region |
| `EmptyState` | `title`, `message`, `icon`, `actionLabel`, `onActionPress` | Always offers the next action when one exists |
| `ProgressSegments` | `items`, `accessibilityLabel` | Label states the count, for example "3 of 5 done" |
| `TapToPayStatus` | `state`, `headline`, `message` | Announces state changes. Reduced motion respected |
| `ChatBubble`, `ScanFrame` | `text`; `title`, `message`, `icon` | Decorative frame for camera and document screens |

## 7. Gaps to confirm against the boards

The catalogue above is what exists. These are repeated patterns on the mobile boards that are not yet components. Each needs a short check against the boards before it is built, and each must stay presentational.

| Candidate | Seen on | Notes |
|---|---|---|
| `JobCard` (featured "next job") | Main, Jobs | Time, title, suburb, status, primary action slot |
| `ContactBar` (Call and Text) | JobDetail | Two large actions, 44px minimum |
| `DocumentRow` (name, issuer, expiry, status) | Documents, Readiness | Can be a `ListRow` plus `StatusText`. Build only if the repeated layout justifies it |
| `ReviewCard` | Reviews | Stars, text, reply |
| `StarRating` | Reviews, Profile | Display and input modes. Colour from the `star` token |
| `Toast` or `Snackbar` | Offline sync, saved | Live region, auto-dismiss, reduced motion |
| `BottomSheet` | Pickers, confirmations | Needs a focus trap and a close action. Defer unless a screen needs it |
| `Skeleton` | Loading lists | Static under reduced motion |

Out of scope for this package: maps (`TradieMapView` keeps its native map dependency in the app), camera and scanner views, and anything that calls a service.

## 8. Cross-cutting requirements

1. Accessibility. Correct role, label and state on every interactive element. Minimum touch target 44 by 44, with `hitSlop` for small text actions. Contrast AA or better in both schemes (the 2026-11-28 ADR lists the measured pairs). Status is never colour only.
2. Dark mode. Every component renders correctly in both palettes. No component reads the old static `Colors`.
3. Reduced motion. Animated components read `AccessibilityInfo.isReduceMotionEnabled()` and switch state without animation when it is on.
4. Font scaling. On by default. Large numbers cap at 1.3. Layouts must not clip at 200 percent.
5. Purity. No imports from the app, the API client, stores, navigation, i18n or analytics. Components take strings and callbacks only.
6. Styling API. Every component accepts `style` where it makes sense and `testID`. Icon-only components require `accessibilityLabel` in their type.
7. Controlled inputs. Inputs are controlled (`value` and `onChange`). No hidden internal state except transient animation values.
8. Exports. Named exports only, one public entry. Internal helpers are not exported.
9. Copy. Components contain no user-facing text of their own, except fixed accessibility strings that must be overridable by prop.
10. Performance. Memoise list-row components. Avoid inline style objects in lists. No work in render beyond layout.

## 9. Migration from the app

Goal: no screen changes in the first step.

1. Create the package and move `src/theme/*` and `src/components/ds/*` into it, with their tests. Keep the file contents unchanged.
2. In the app, replace `src/components/ds/index.ts` and `src/theme/index.ts` with re-exports from `@tradiemate/ui-native`. Existing imports keep working.
3. Run the app's type-check, lint and tests. The result must match the baseline.
4. Update screens to import from the package directly, one feature folder at a time, and then delete the re-export shims.
5. Keep `src/components/ui/*` marked deprecated until no screen imports it, then delete it.
6. Keep `DesignCatalogScreen` in the app (it needs the dev menu). It imports every component from the package.

The 2026-11-28 ADR is partly superseded (component location). The new ADR must say so and link back.

## 10. Verification

Per component:
- Render test in light and dark (snapshot plus one behaviour assertion).
- A11y test: role, label and state present, touch target at least 44.
- Reduced motion test where the component animates.
- Type test: required props such as `accessibilityLabel` fail to compile when missing.

Per package:
- `npm run type-check` passes.
- Jest passes with coverage reported for `src/`.
- Palette test passes against `docs/design/design-rules.json`.
- Parity test against `packages/ui/src/tokens.ts` shared keys passes.
- Lint boundary: extend `eslint.config.boundaries.mjs` so `packages/ui-native/src/**` cannot import `tradie-mate-app`, `tradie-mate-api`, `tradie-mate-business` or `@tradiemate/ui`.
- Contrast check: a script computes the ratio for every text and background pair in both palettes and fails below 4.5 for text and 3 for non-text.

Against the design:
- The catalog screen shows every component in both schemes. A reviewer compares it side by side with the matching mobile boards. Record the result in the PR as a checklist with one line per component.

Against the app:
- `tradie-mate-app` type-check, lint and tests pass. The app launches on iOS and Android and the catalog screen renders.

## 11. Delivery plan

| Phase | Work | Output |
|---|---|---|
| 0 | ADR, human approval | Approved ADR |
| 1 | Package scaffold, theme, icons, `AppText`, Metro and Jest wiring, lint boundary | Package builds in the app with the theme only |
| 2 | Move the 37 existing components with tests, add re-export shims | App unchanged, all tests green |
| 3 | Gap components that the boards justify (section 7) | New components with tests and catalog entries |
| 4 | Migrate screens to direct imports, delete shims and deprecated components | Clean imports |
| 5 | Optional: shared tokens source for web and native | Separate ADR |

## 12. Open questions

1. Workspace or `file:` dependency for the app (section 3)? Recommendation: workspace.
2. Source or `dist` distribution? Recommendation: source.
3. Should `SignaturePad` offer a typed-name fallback for users who cannot draw?
4. Which gap components in section 7 are in scope now? Recommendation: `JobCard`, `ContactBar`, `StarRating`, `Toast`.
5. When is Inter bundled, and who owns that step?
6. Do the business apps ever need these components (React Native Web), or is this mobile only? If yes, the package needs web-safe checks in CI.
7. Does `tradie-mate-app/DESIGN.md` (the older "TradieFlow Pro" neo-brutalist notes) get deleted? It contradicts the current design and could mislead agents.

## 13. Acceptance

- ADR approved and signed off before any code moves.
- `packages/ui-native` exists with the layout in section 4 and the entry in section 3.
- All 37 existing components are in the package, each with light and dark tests.
- The app imports from the package and its type-check, lint and tests pass with no screen changes.
- No colour, radius, size or font value is hard-coded in the package.
- Palette and web-parity tests pass.
- The lint boundary rule is in place and passing.
- The catalog screen has been reviewed against the mobile boards and the checklist is attached to the PR.
