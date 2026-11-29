# ADR: A UI component set for the mobile app following Claude Design (light + dark)

## Metadata
- **Created:** 2026-11-28
- **Status:** `STATUS: APPROVED`
- **Scope of impact:** `tradie-mate-app` (plus `design/design-rules.json`)
- **Related spec:** N/A. Design source: the Claude Design canvas "TradieMate — App & Website Screens" (version 1795784406-c850, 63 artboards), along with `design/design-rules.json`.

---

## 1. Context & Problem to solve
- The new design canvas has about 30 mobile screens (each with a light version, most with an added dark version). The app currently has only 7 basic components in `src/components/ui/` (AppButton, AppCard, EmptyState, FormField, IconButton, SlideToConfirm, StatusBadge). These components follow the old style: filled-background badges, 0.5px borders, MaterialCommunityIcons icons, no dark mode.
- `src/constants/colors.ts` uses `textMuted: #888888`. On the `#FAFAF8` background this color only reaches **3.39:1**, failing WCAG AA for normal text. The new design uses `#605E58` (6.20:1).
- The user's requirement: **build all the UI components first, no features yet** (no API wiring, no changes to the existing navigation flow).
- Constraints:
  - React Native 0.85. `react-native-svg`, `reanimated` and `gesture-handler` are already available, no extra library installed.
  - `packages/ui` is a react-dom (web) package, mobile cannot share it.
  - The Inter font is **not yet bundled** into the app (not in `UIAppFonts` or `assets/fonts`).

---

## 2. Proposed options & Trade-offs
### Option A (Chosen): A new component directory `src/components/ds/` + a light/dark theme provider
- **Technical description:**
  - `src/theme/`: `palette.ts` (light/dark generated from `design-rules.json` v2.2), `tokens.ts` (font sizes, corner radii, spacing, sizes), `ThemeProvider` (following `useColorScheme`, allowing a forced `light`/`dark`) and `useTheme()`. The context default is light, so a component still runs without a provider (e.g. in tests).
  - `src/components/ds/`: about 40 purely presentational components, exported via `index.ts`. Every color comes from `useTheme()`, none hard-coded. No component calls an API or store.
  - `Icon`: a set of thin 1.75-stroke SVG icons, with paths taken directly from the design, plus a few missing icons drawn in the same style.
  - `DesignCatalogScreen` (enabled only when `__DEV__`): a screen showing every component, with a light/dark toggle, opened from Profile. Used to review the interface on a real device.
  - `colors.ts` (the old palette): change `textMuted` to `#605E58`, `textSubtle` to `#686660` so existing screens meet the contrast standard. The remaining keys stay unchanged.
  - The old components in `src/components/ui/` **stay** and are marked deprecated. Each screen moves to the new components as it is redone per the design.
- **Pros:** does not break any running screen; dark mode exists at the component layer; each later screen only needs reassembling.
- **Cons / Trade-offs:** two component sets coexist for a while. Old screens have no dark mode yet because they still use static `Colors`.
- **Risks & Mitigations:** accidentally using an old component is mitigated by a `@deprecated` note and the `ds/index.ts` barrel. The missing Inter font means components fall back to the system font (SF/Roboto) and a follow-up will bundle Inter.

### Option B: Edit the components in `src/components/ui/` directly
- **Why not chosen:** the old API (`variant: 'outline' | 'danger'`, MaterialCommunityIcons `iconName`, filled-background badges) differs sharply from the design. Editing in place would change the look of every existing screen at once before the screen layouts are redone.

### Option C: Use an external UI library (Tamagui, RN Paper…)
- **Why not chosen:** the design is very minimal and has its own rules (no shadows, status dots instead of badges). An external library would have to be overridden almost entirely, plus adds a large dependency.

---

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader
- Every interactive element uses `Pressable` with the correct `accessibilityRole`: `button`, `link`, `switch`, `checkbox`, `tab`/`tablist`, `adjustable` (SlideAction), `header` (screen title).
- State is announced via `accessibilityState`: `selected` (segmented, chip, tab bar, date selection), `checked` (Switch, SelectableRow), `expanded` (ExpandableOption), `disabled`/`busy` (a loading Button).
- `IconButton` and `Fab` **must** pass an `accessibilityLabel` (enforced via TypeScript). Decorative icons are hidden from the screen reader.
- The `Banner` danger tone uses `accessibilityRole="alert"` with `accessibilityLiveRegion="polite"`. `OtpInput` reads as "Code, entered 4 of 6 digits". `BarChart` has an `accessibilityLabel` summarizing the figures and the highlighted bar.
- `SlideAction` supports `accessibilityActions: activate`: a VoiceOver/TalkBack user double-taps to confirm, not required to swipe.
- `StatusText` always has text alongside the colored dot. Color is never the only channel of information.

### 3.2. Keyboard & Navigation
- Focus order follows render order (top to bottom, left to right).
- `TextField`/`PhoneField` have a visible label, linked to the input via `accessibilityLabel`. On focus there is a `cta` 1.5px border to clearly show the state (the original design drops the outline; we add it back).
- `NumberPad` has a label for the delete key ("Delete"). Empty keypad cells are hidden from the screen reader.
- These components have no modal or overlay, so no focus trap is needed yet.

### 3.3. Visual, Cognitive & Motor
- **Contrast (measured per WCAG):**

  | Color pair | Ratio |
  |---|---|
  | muted `#605E58` / canvas `#FAFAF8` | 6.20 |
  | subtle `#686660` / fill `#F3F2EE` | 5.12 |
  | cta `#2E6B45` / canvas (link text) | 6.08 |
  | white / cta (primary button) | 6.35 |
  | warnText `#8A5203` / warnTint `#FBF3E2` | 5.78 |
  | dangerText `#A32B2A` / dangerTint `#FCEBEB` | 6.21 |
  | ctaTintText `#1F3D2B` / ctaTint `#EAF1EC` | 10.39 |
  | darkMuted `#A3A19A` / darkFill `#242422` | 6.01 |
  | darkGreen `#6FBF8A` / darkCanvas | 8.48 |
  | darkDanger `#F08A87` / darkFill | 6.44 |

  The status dots `warnDot #BA7517` (3.56) and `dangerDot #D94140` (4.20) are non-text components, meeting the 3:1 level and always accompanied by text. The `neutralDot #9A978E` dot (2.79) only accompanies the "To do" text and carries no meaning on its own.
- **Touch target:** a minimum of 44×44 for every interactive element. The primary button is 56 tall, an in-card button 52, the Fab 56, a number key 60, SlideAction 64. Text buttons use `hitSlop` to reach 44.
- **Text:** the smallest is 12px (tab labels), main content from 14px up. `allowFontScaling` is on by default. Very large numbers (display 48) limit `maxFontSizeMultiplier` to 1.3 so the layout does not break.
- **Reduced motion:** Switch, ExpandableOption, SlideAction and the tap-to-pay effect read `AccessibilityInfo.isReduceMotionEnabled()`. When on, drop the animation and change state immediately.

---

## 4. Verification Plan
- [x] `npm run type-check`, `npm run lint` (0 errors), `npm test -- --runInBand`.
- [x] Unit test: render DesignCatalog in both light and dark; interact with Switch, SegmentedControl, NumberPad/OtpInput, SelectableRow, ExpandableOption, SlideAction (the `activate` accessibility action).
- [ ] Manual check on a real device with VoiceOver/TalkBack via DesignCatalog (not done in this session).

### Follow-up (outside this ADR's scope)
- Bundle the Inter font 400/500/600 for iOS and Android.
- Move `AppNavigator` to 4 tabs per the design, using `BottomTabBar` (a navigation-flow change, so it needs its own ADR).
- Redo each screen with `components/ds`, then remove the old `components/ui`.

---

## 5. Human Sign-off
- **Decision:** `APPROVED`
- **Approver:** Khang Vo (repo owner)
- **Approval date:** 2026-11-28
- **Notes / Attached conditions:** The user asked to implement right in the chat: "go ahead and follow the claude design, create all the UI components for the app first, update the design rules if needed". The scope is limited to UI components, no features yet. This ADR records the approach; the user can review it later and ask for changes.
