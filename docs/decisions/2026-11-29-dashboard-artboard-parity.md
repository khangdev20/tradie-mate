# ADR: Restore dashboard prototype artboard parity

## Metadata

- **Date:** 2026-11-29
- **Status:** `STATUS: APPROVED`
- **Scope:** `tradie-mate-web`, the eight dashboard routes listed below
- **References:** [Business website and panel spec](../specs/2026-11-28-business-website-and-panel.md), [web design system](../web_design_system_v2_spec.md), and [approved dashboard component ADR](./2026-11-29-web-dashboard-component-library.md)

## 1. Context and problem

Eight dashboard routes differ from the main content in their supplied `design/Site*.dc.html` artboards. The dashboard remains a prototype with static sample data and client-side interactions. The scope covers the listed route content and its existing components. The sidebar, shell, dependencies, and service contracts are outside that scope.

## 2. Proposed approach and trade-offs

Use existing dashboard and design-system components with the `--tm-*` palette, keeping state in the current client components where needed.

| Route | Artboard | Proposed change |
| --- | --- | --- |
| Settings | `SiteSettings` | Restore the two signed-in sessions with the current-session marker and iPhone sign-out action. Restore the full Google helper paragraph and render the share preview as a grey image band, domain, and business name. |
| Team | `SiteTeam` | Add the invite panel alongside the permissions matrix. Use the labelled contact input and existing segmented control with Tradie selected initially, role-specific help, and a sample Send invite action. |
| Insights leads | `SiteInsightsLeads` | Reuse the stacked bar for the seven paid-work shares, with token-derived colours and matching text labels and percentages. Keep the data table semantic and use its source rows as the visual key where practical. |
| Insights repeat | `SiteInsightsRepeat` | Apply the primary button variant to Text all 14 and keep the remaining actions secondary. |
| Reports | `SiteReports` | End the right column with the BAS panel. |
| Domain | `SiteDomain` | Remove the persistent customer-preview links and restore the live panel heading and three check labels. |
| Template store | `SiteTemplateStore` | Render the artboard empty state and reset both filter groups with Show all templates. |
| Template purchase | `SiteTemplateBuy` | Update the purchase-dialog footer to the artboard text, including Visa ending 4821. |

The existing sample-action convention presents sign-out and invite controls as unavailable in the prototype. The contact field and role picker remain interactive. Existing chart colours may need additional shades derived from current tokens. An additive chart option lets the leads view supply those shades while preserving the charts used elsewhere. The purchase footer is rendered only in the purchase dialog within the shared Harbour preview component.

A separate implementation for each artboard would give each route full control over layout and styling. It would duplicate design-system controls and increase the chance of inconsistent keyboard behaviour and status styling.

## 3. Pre-decision human accessibility and UX audit

### 3.1. Semantics and screen readers

- Use sections with headings in order, a semantic device list, and semantic tables with labelled column headers. Keep `aria-current` on the active navigation links.
- Provide visible contact and role labels, expose the role selection state, and associate role help with the control. Name the sign-out action with its device context while keeping the visible label.
- Treat the bar and swatches as decorative when the source names and exact shares are available as text. Use dot and text status indicators and keep the empty-state message available to assistive technology.

### 3.2. Keyboard and navigation

- Keep focus order in reading order and use existing focus-visible indicators. Place the invite panel below the table when space is limited and allow the table to scroll horizontally.
- Make the reset action keyboard operable and return focus to the filters when the reset button disappears. Preserve the native purchase dialog’s modal focus behaviour, Escape handling, and return focus on dismissal.

### 3.3. Visual, cognitive, and motor accessibility

- Use the design-system text and control tokens for WCAG AA contrast, targeting 4.5:1 for normal text and 3:1 for large text and visual control boundaries. Keep chart information available in text and use clear text for statuses and control state.
- Use a minimum 44 by 44 CSS pixels for new interactive targets and aim for 48 pixels on the invite field and action.
- Add no animation and use the existing reduced-motion treatment on shared controls.

## 4. Verification plan

- [ ] Run `npm run type-check`, `npm run lint`, and `npm run build` in `tradie-mate-web`. Confirm all eight routes appear in the build output.
- [ ] Compare the affected route states with the artboards and exercise the role picker, store reset, and purchase dialog by keyboard.
- [ ] Inspect accessible roles, labels, active navigation, headings, and table structure in a browser accessibility snapshot when available.

## 5. Human sign-off

- **Decision:** `APPROVED`
- **Reviewer:** Khang Vo (repo owner)
- **Date:** 2026-11-29
- **Conditions:** Approved in chat ("Fix all the diverging routes to match the artboards"). Parity-only fixes within the approved dashboard component ADR; no architecture, dependency, or contract change.
