# ADR-0034-A1 (amendment): Add an optional `status` prop to `TextField` in `@tradiemate/ui-native`

## Metadata
- **Date created:** 2026-12-05
- **Status:** `STATUS: APPROVED` <!-- Valid values: PENDING_HUMAN_APPROVAL | APPROVED | REJECTED -->
- **Amends:** [ADR-0034 ui-native extraction (APPROVED)](2026-12-02-ui-native-package-extraction.md) — the package's component set. The 2026-11-28 mobile UI component library ADR's a11y audit and contrast measurements stay in force. This is the **first** change to a `packages/ui-native` component since extraction; ADR-0038 and ADR-0038-A1 both froze the package and migrated app screens around it. ADR-0038-A1 dropped the ABN field's amber/green border tint because `TextField` had no border-colour prop and noted the information was still carried by the text below; this amendment restores the visual state the right way, inside the package.
- **Scope of impact:** `packages/ui-native` — one new optional prop on `TextField` (`src/components/ds/TextField.tsx`) plus tests; and the single caller `tradie-mate-app/src/screens/auth/ABNScreen.tsx` (+ its test). **No change** to any other component, to the palette/tokens, to other screens, navigation, API, stores, i18n or copy. No new dependencies. Default `TextField` behaviour is unchanged.
- **Related spec:** [`docs/specs/2026-12-02-ui-native-package.md`](../specs/2026-12-02-ui-native-package.md) (the package owns field states; this fills a gap rather than inventing a screen-specific style).
- **Design source:** `docs/design/design-rules.json` v2.2; status colours reuse the ADR-0034 contrast-measured tokens (`positiveDot`, `warnDot`, `dangerText`).

---

## 1. Context & Problem to Solve

- `TextField` today has two border states: a transparent border that turns to `accentText` on focus, and a `dangerText` border driven by the existing `error?: string` prop (which also renders an alert icon + danger text in a polite live region). There is **no** way to show a non-error validation tint (e.g. "incomplete so far" amber, or "verified" green) on the border.
- The ABN field in `ABNScreen` originally tinted its border amber/green/red to reflect ABR lookup state. ADR-0038-A1 removed that tint when migrating off the deprecated `FormField` (TextField had no equivalent prop) and kept only the text below. The request is to restore the **visual** state through the package, correctly: colour must always be paired with helper text, never carry meaning on its own (WCAG 1.4.1).
- Verified facts (checked against the code):
  - `TextField` is a forwardRef wrapper used by `PhoneField`, `SearchField`, and screens. Border is drawn by the inner `styles.field` view; `focused` and `errored` style overrides already exist.
  - Palette tokens that fit, already measured in ADR-0034 and enforced by `check:contrast`: `positiveDot` (#2E6B45 light / #6FBF8A dark), `warnDot` (#BA7517 / #E0A24A), `dangerText` (#A32B2A / #F08A87, already the error border). These are used as status-dot/text colours elsewhere, so they are vetted as non-text indicators ≥3:1 against the field fill.

---

## 2. Proposed approach

Add one optional prop:

```ts
status?: 'default' | 'success' | 'warning' | 'error'   // default: 'default'
```

**Border colour (uses existing tokens only):**
| `status` | border colour |
|---|---|
| `default` | unchanged (transparent, or `accentText` while focused) |
| `success` | `positiveDot` |
| `warning` | `warnDot` |
| `error` | `dangerText` (same as the existing `error` prop border) |

**Rules that keep it accessible and non-breaking:**
1. **Default unchanged.** With no `status` (or `status="default"`) the component renders exactly as today. The focus ring still applies on top of any status tint while the field is focused, so focus is never hidden.
2. **The `error` string prop keeps full precedence.** If `error` is set, the border is `dangerText` and the alert-icon + polite live-region message render as now, regardless of `status`. `status` only adds a tint when there is no `error` string.
3. **Colour is never the only channel.** `status` changes only the border tint; it never adds or removes text. The **caller must pass accompanying text** (`error` for the error case, `hint` for success/warning) so the state is always conveyed in words too. The component does not invent copy. This matches how `StatusText` is always a dot *plus* a label.
4. **No new token, no palette edit, no new icon.** Border-only change; the success/warning cases do not add an icon (the existing alert icon stays tied to the `error` message path).

The prop is applied by adding `status` to `TextFieldProps`, computing a border style from the table, and composing it into the `styles.field` array after `errored` so precedence rule 2 holds. `PhoneField`/`SearchField` inherit it for free (they spread `TextFieldProps`).

### 2.1 Alternatives considered
- **Expose a raw `borderColor` prop.** Rejected: lets callers pass arbitrary, unmeasured colours and bypass the token system / contrast guarantees; `status` keeps it to vetted tokens.
- **Add a success/warning icon like the error path.** Rejected for this change: not required ("pairs the colour with the helper text"), and would need icon names/semantics decisions. Text pairing already satisfies 1.4.1. Can be a later ADR if design wants it.
- **Keep the tint in the ABN screen only (local style).** Rejected: that is the screen-specific styling ADR-0038 forbids; the field state belongs in the package so every field benefits and stays consistent.

---

## 3. Pre-Decision Human Accessibility & UX Audit

- **1.4.1 Use of colour (AA):** satisfied by rule 3 — the border tint is always accompanied by helper text the caller supplies. On the ABN field: warning tint ↔ the existing "Still needed / ABR" warning text, success tint ↔ a short "ABN verified"-style hint, error tint ↔ the existing `error` string. No state is colour-only.
- **1.4.11 Non-text contrast (AA):** border tints reuse `positiveDot`/`warnDot`/`dangerText`, already measured ≥3:1 against the field `fill` in ADR-0034 (enforced by `check:contrast`). `check:contrast` is re-run; no new token is introduced.
- **2.4.7 / focus visibility:** the focus ring still overrides the status tint while focused, so keyboard/VoiceOver focus remains visible on a validated field.
- **Screen reader:** unchanged. `status` adds no new node; the `error` live region and `accessibilityHint` behave exactly as today. Success/warning text is the normal `hint` line.
- **Reduced motion / motor / target size:** no motion, no layout or size change; the field stays 56px.
- **Dark mode:** both schemes covered by new light+dark tests; tints come from the scheme-aware palette.

---

## 4. Verification Plan
- [ ] `packages/ui-native`: `npm run type-check`, `npm test` (new light+dark cases: each `status` sets the documented border token; `default` keeps transparent/accent; `error` string still wins over `status`), `npm run check:contrast` (must stay green).
- [ ] `tradie-mate-app`: `npm run type-check`, `npm run lint` (0 errors), `npm test -- --runInBand` (ABN + board-less tests still pass).
- [ ] ABN field shows: `warning` while the form/ABN is incomplete, `success` when the ABN is valid, `error` when the ABN fails the Luhn check — with the helper text below kept in every state.
- [ ] **Not runnable here (stated in the report):** iOS/Android simulator visual + VoiceOver/TalkBack pass.

---

## 5. Human Sign-off
- **Decision:** `APPROVED`
- **Approver:** Khang Vo
- **Date approved:** 2026-12-05
- **Notes / Attached conditions:**
  1. A `status` other than `'default'` without a `hint` or `error` renders a dev-mode warning (`console.warn` guarded by `__DEV__`), covered by a test. The component never invents copy — the warning tells the caller to supply the paired text.
  2. `check:contrast` must include `positiveDot` and `warnDot` against the `TextField` fill in **both** light and dark schemes (add those pairs to the script; no palette or token change). It must pass.
  3. In `ABNScreen`, announce the ABN result to screen readers when it changes (polite live region or `AccessibilityInfo.announceForAccessibility`), without changing the copy. Add a test for it.
