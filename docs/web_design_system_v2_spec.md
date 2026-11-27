# TradieMate Web — Design System v2 Implementation Spec

Canonical source: `docs/TradieMate_Design_System.html` (2443 lines; single `<style>` block L8–936; CSS-token copy L1947–1981; design rules L1985–2010; hidden SVG sprite L942+).
Audited code: `tradie-mate-web/src/**` (28 files) and `packages/ui/src/**` (7 files).
All values below are transcribed verbatim from the canonical HTML; hex is case-exact as written in the file.

## 1. Tokens (verbatim from docs/TradieMate_Design_System.html)

### 1a. Light-mode `:root` (L9–79) — grouped by the file's own comment headers

- **`/* ═══ 1. IMMUTABLE COLOR PALETTE — Outdoor Glare & Contrast Tuned ═══ */`**
  - `--bg-base: #FAFAF8` — comment: "Warm canvas for sunlight readability"
  - `--bg-surface: #EDECEA` · `--bg-elevated: #FFFFFF`
  - `--border: #E8E6E0` · `--border-strong: #D4D1CB`
  - Text tokens (comment: "WCAG AA Compliant >= 4.5:1 against #FAFAF8 & #FFFFFF"): `--text-primary: #1A1A1A` (16.5:1) · `--text-muted: #605E58` (5.8:1) · `--text-subtle: #686660` (4.8:1)
  - Primary Action CTA — Forest Green: `--cta: #2E6B45` · `--cta-dark: #1F3D2B` · `--cta-light: #C0DD97` · `--cta-pale: #EAF3DE`
  - Semantic Palettes: `--success: #5B8E1F` · `--success-pale: #EAF3DE` · `--success-light: #C0DD97`
  - `--warning: #B26F12` · `--warning-text: #8A5203` (comment: "High-contrast text on warning-pale") · `--warning-pale: #FAEEDA` · `--warning-light: #FAC775`
  - `--danger: #D94140` · `--danger-pale: #FCEBEB` · `--danger-light: #F7C1C1`
  - `--info: #2F7EC9` · `--info-pale: #E6F1FB` · `--info-light: #B5D4F4`
  - `--stone: #5A5955` · `--stone-pale: #F1EFE8` · `--stone-light: #D3D1C7`
- **`/* ═══ 2. SPACING SYSTEM (4px base unit) ═══ */`** — `--sp1:4px; --sp2:8px; --sp3:12px; --sp4:16px; --sp5:20px; --sp6:24px; --sp8:32px; --sp10:40px; --sp12:48px; --sp16:64px`
- **`/* ═══ 3. SQUIRCLE RADII SCALE ═══ */`** — `--r-xs:6px; --r-sm:10px; --r-md:14px; --r-lg:18px; --r-xl:24px; --r-pill:999px; --r-full:9999px`
- **`/* ═══ 4. TYPOGRAPHY & TIMING ═══ */`**
  - `--font: 'Inter', -apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Segoe UI', sans-serif;`
  - `--mono: 'SF Mono', 'Fira Code', 'Roboto Mono', monospace;`
  - Animation timing: `--duration-fast: 120ms; --duration-base: 200ms; --duration-slow: 300ms;`
  - `--ease-standard: cubic-bezier(0.2, 0, 0, 1); --ease-spring: cubic-bezier(0.19, 1, 0.22, 1); --ease-in-out: cubic-bezier(0.4, 0, 0.2, 1);`
- **`/* ═══ 5. TOUCH TARGETS (Gloved-hand safety) ═══ */`** — `--touch: 44px` (comment: "Absolute minimum for all interactive elements") · `--touch-field: 48px` (comment: "Field-facing primary action minimum")
- **`/* ═══ 6. ELEVATION TOKENS (Micro-depth, no colored blur glow) ═══ */`**
  - `--shadow-hairline: 0 0 0 1px rgba(0,0,0,0.06);`
  - `--shadow-card: 0 1px 3px rgba(0,0,0,0.04), 0 4px 12px rgba(0,0,0,0.025);`
  - `--shadow-elevated: 0 2px 6px rgba(0,0,0,0.03), 0 10px 24px -4px rgba(0,0,0,0.06);`
  - `--shadow-float: 0 8px 30px rgba(0,0,0,0.12), 0 2px 8px rgba(0,0,0,0.04);`
  - `color-scheme: light; /* Locked to Australian Field Sunlight Light Mode */` (L78)

### 1b. Dark tokens (L85–100) — `[data-theme="dark-preview-only"]` override block

Only **15 tokens** are overridden; `--cta`, `--cta-dark`, `--cta-light`, all `-light`/strong semantic colors, spacing/radii/fonts/timing/elevation stay identical to light. Selector is required; there is no `@media (prefers-color-scheme)` hook and the file's header comment (L81–84) says the system OS dark override is *disabled*.

- `--bg-base: #141514` · `--bg-surface: #1E201E` · `--bg-elevated: #262926`
- `--border: #323632` · `--border-strong: #454B45`
- `--text-primary: #F5F5F2` · `--text-muted: #A8A69E` · `--text-subtle: #8A8880`
- `--cta-pale: #1A3324` · `--success-pale: #1A3324` · `--warning-pale: #36260F` · `--danger-pale: #361414` · `--info-pale: #12283D` · `--stone-pale: #282725`

### 1c. Notes

- The human-readable copy block "CSS Tokens (v2.0)" (L1947–1981) is an *abridged* paste-snippet: it omits `--sp*`, `--r-*`, `--font`, `--mono`, elevation shadows and cta-light/danger-light/etc., and rewords comments ("WCAG AA Tuned >= 5.8:1", "Forest Green"). The live `:root` above is authoritative.
- Hard-coded literals used *by the spec's own CSS* (not tokens): `.btn-p` text `#fff` (L766), `.btn-d:hover #bf3433` (L770), `.btn-ok:hover opacity:.9` (L771), toggle thumb `#fff` + shadow `rgba(0,0,0,0.2)` (L837), `.xero-badge` sky trio `#E6F4FA`/`#137B9C`/`#B8E4F2` (L556–561), code block `#1A1A1A`/`#C0DD97` (L880–881), toast `#1A1A1A`/`#FFFFFF` (L887), `.btn-p` inset highlight `rgba(255,255,255,0.2)` + outer `rgba(46,107,69,0.25)` (L766), `.scopy rgba(0,0,0,.6)` (L721). These are acceptable only in their stated role (self-shadow, icon fills, mono code surfaces).

## 2. Typography scale

Font import (L7): `https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&display=swap` — Inter, **weights 400/500/600 only** (700 is forbidden by rule, see below).

Base CSS (L104–115), verbatim:
```css
body{
  font-family:var(--font);
  background:var(--bg-base);
  color:var(--text-primary);
  font-size:14px;
  line-height:1.6;
  -webkit-font-smoothing:antialiased;
  -moz-osx-font-smoothing:grayscale;
  text-rendering:optimizeLegibility;
  font-feature-settings:"cv02","cv03","cv04","cv11","tnum";
  -webkit-tap-highlight-color:transparent;
}
```

Canonical scale (Typography Scale section, L1706–1712; also sec-desc L1705: "Weight 600/500 heading · 400 body… font-feature-settings (cv02, cv03, cv04, cv11, tnum)"):

| Role | size · weight | letter-spacing |
|---|---|---|
| Display heading | 28px · 600 | -0.6px |
| Section title | 22px · 600 | -0.4px |
| Card title | 18px · 600 | -0.3px |
| List item title | 15px · 500 | — |
| Body (descriptions, notes, invoice items) | 14px · 400 | — |
| Caption (timestamps, metadata) | 12px · 400 | (color `var(--stone)`) |
| SECTION LABEL (uppercase) | 10px · 600 · caps | 0.08em (color `var(--stone)`) |

Supporting rules already in the file: `.sec-title` 22px/600/-0.4px (L140); `.sv` stat value 22px/600/-0.5px `font-variant-numeric:tabular-nums` (L791); `.sl` stat label 10px/600 uppercase 0.04em (L790); `.ds-hero h1` 32px/600/-1px (L897, doc-only hero, 24px at ≤600px L927); `.tm-empty-title` 15/600, `.tm-empty-desc` 12.5/400 stone (L680–681); `.lit` 14/500; `.lis` 12 stone; `.lia` 14/600 tabular (L853–856); `.fl` label 12/500 (L796); `.input` 14px (L805). Light/dark identical (no typography overrides in dark block).

Hard rule (Design Rules v2.0, L1994): "✕ **Never use font weight 700 (Bold):** Maximum weight is 600 (Semi-bold)". Buttons are 13.5px/500 (`.btn`, L759–760; `.btn-sm` 12.5px L772, `.btn-lg` 15px L773); `.badge` 11px/500 (L777).

## 3. Component recipes

Shared interaction CSS (L117–123): all interactive elements (`button, .btn, .chip, .cswatch, .icard, .li, .tm-tab-item, .tm-dial-btn, .tm-contact-btn, .tm-seg-item, .icon-btn, summary, .ds-tabs button, .view-btn`) get `transition: transform var(--duration-fast) var(--ease-standard), background-color …, border-color …, box-shadow …` and `:active { transform: scale(0.975) }`. **No `:disabled` styling and no global `:focus-visible` ring exist in the spec** — focus affordance is defined per-input only (ring below). Hover states below are the only hover states defined.

- **Buttons** — `.btn` base (L750–765): inline-flex centered, `gap: var(--sp2)`, `min-height: var(--touch)` (44px), `padding: 0 var(--sp5)`, `border-radius: var(--r-sm)` (10px), `font-family: var(--font)`, 13.5px/500, no border, `white-space: nowrap`. Variants (L766–774):
  - `.btn-p` (primary): `background: var(--cta); color:#fff; box-shadow: inset 0 1px 0 rgba(255,255,255,0.2), 0 2px 6px rgba(46,107,69,0.25)`; hover → `var(--cta-dark)`.
  - `.btn-s` (secondary): `background: var(--bg-surface); color: var(--text-primary); border:1px solid var(--border)`; hover → background `var(--border)`.
  - `.btn-o` (outline): transparent, `color: var(--cta); border:1px solid var(--cta)`; hover → background `var(--cta-pale)`.
  - `.btn-g` (ghost/cancel): transparent, `color: var(--stone); border:1px solid var(--border)`; hover → `color: var(--text-primary); background: var(--bg-surface)`.
  - `.btn-d` (danger): `background: var(--danger); color:#fff`; hover → `#bf3433`. `.btn-ok` (info): `background: var(--info); color:#fff`; hover → `opacity:.9`.
  - Sizes: `.btn-sm` `min-height:44px; padding:0 var(--sp4); font-size:12.5px; border-radius:8px` ("Raised to 44px touch target"); `.btn-lg` `min-height:52px; padding:0 var(--sp8); font-size:15px`; `.btn-block{width:100%}`.
- **Cards** — `.card` (L786): `background: var(--bg-elevated); border:1px solid var(--border); border-radius: var(--r-md)` (14px); `padding: var(--sp5)`; `box-shadow: var(--shadow-card)`. `.card-s` (L787): same but `background: var(--bg-surface)` and no shadow. Accent pattern (Next Job card, markup L1783): same `.card` + `border-left:4px solid var(--cta)`; kicker 10px uppercase stone; title 16px/600; address 13px stone w/ 13px icon; action buttons 48px tall. Stat boxes: `.sb` surface card + `.sl` 10px uppercase label + `.sv` 22px/600 tabular + `.ss` 10.5px subtle (L789–792). Doc cards `.ds-card`: radius `var(--r-lg)` (L892). Never: colored blurry drop shadows (rule L1992).
- **Badges** — `.badge` (L777): `display:inline-flex; gap:4px; padding:4px 10px; border-radius: var(--r-pill); font-size:11px; font-weight:500`; **no border**. Variants: `.b-ok` `background: var(--success-pale); color: var(--success)`; `.b-w` `background: var(--warning-pale); color: var(--warning-text)`; `.b-d` `--danger-pale/--danger`; `.b-i` `--info-pale/--info`; `.b-n` (neutral) `--stone-pale/--stone`; `.b-c` (brand) `--cta-pale/--cta` (L778–783). Icons are 12px micro outline SVGs filled with the same fg color (markup L1770–1775). Brand exception `.xero-badge` (L556–561): pill, 11px/500, `background:#E6F4FA; color:#137B9C; border:1px solid #B8E4F2`.
- **Chips** — `.chip` (L843): inline-flex, `gap: var(--sp2)`, `padding:10px 16px`, `border-radius: var(--r-pill)`, `border:1px solid var(--border)`, `background: var(--bg-elevated)`, 13px, cursor, `min-height:44px`. Hover → `border-color: var(--cta-light); background: var(--cta-pale)`. `.chip.on` → `background: var(--cta); border-color: var(--cta); color:#fff`; icon fill toggles `#fff`/`#5A5955` (L845–846, script L2053–2059).
- **Form inputs** — label `.fl` 12px/500 (L796); hint `.fh` 11px stone (L797). `.input` (L798–812): `min-height: var(--touch)` (44px), `padding:0 var(--sp4)`, `border:1px solid var(--border-strong)`, `border-radius: var(--r-sm)`, `background: var(--bg-elevated)`, 14px `var(--text-primary)`, no outline; **focus**: `border-color: var(--cta); box-shadow: 0 0 0 3px var(--cta-pale)`; `::placeholder{color: var(--text-subtle)}`. Validation: `.input-ok` border `--success` + focus ring `--success-pale`; `.input-err` border `--danger` + ring `--danger-pale` (L813–816); `.ferr` 11px `--danger`. Select `.sel` (L818–831): 44px, custom chevron `stroke='#5A5955'` data-URI, same focus ring. Toggle (L832–840): 44px hit area, track `--stone-light` → checked `--cta`, 18px white thumb translateX(20px).
- **Lists / rows** — `.li` (L849–857): flex row, `gap: var(--sp4)`, `padding: var(--sp4)`, `background: var(--bg-elevated)`, `border:1px solid var(--border)`, `border-radius: var(--r-md)`, `box-shadow: var(--shadow-card)`, cursor; hover → `background: var(--bg-surface)`. Leading icon tile `.liico` 42×42, `border-radius: var(--r-sm)`, `background: var(--cta-pale)` (per-row override allowed, e.g. `--warning-pale` tile + `--warning` icon, L1845). `.lit` 14/500 ellipsis; `.lis` 12 stone; right column `.lia` 14/600 tabular-nums + `.litm` 11 stone. Notifications reuse `.li` anatomy (`.notif`, unread = cta-pale bg + cta-light border, L864–870).
- **Empty states** — `.tm-empty-state` (L662–668): centered, `padding:32px 20px`, `background: var(--bg-elevated)`, `border:1px dashed var(--border-strong)`, `border-radius: var(--r-lg)`. `.tm-empty-icon`: 52px circle, `background: var(--bg-surface)`, `color: var(--stone)`, 24px icon, margin-bottom 12. `.tm-empty-title` 15/600; `.tm-empty-desc` 12.5/400 stone, max-width 280, auto margins, line-height 1.5; CTA `.btn-p .btn-sm` (markup L1639–1648). Skeleton: `.tm-skeleton` gradient shimmer `var(--bg-surface)/var(--border)` 1.6s (L684–693).
- **Data display** — tables (L907–909): `border-collapse:collapse`, cells `padding:12px 10px; border-bottom:1px solid var(--border)`, th 11.5px stone on `var(--bg-base)`; status cells are `.badge b-c`/`.b-n` (markup L1933–1935); toolbar = `.input`/`.sel` + `.btn-o` (L1924–1926); caption 12px stone. Tabs: `.ds-tabs` underline `--cta`, active tab `color: var(--cta); font-weight:600` (L899–901); timeline dot `--cta` (L904); accordion `summary` min-height 44px (L911). (`.ds-toolbar`/`.ds-field` in markup L1923–1925 have **no** CSS rule — they rely on inline `flex`/`style` attributes.)
- **Avatars** — `.av` (L860): 44px circle, `background: var(--cta-pale)`, 13.5px/600 text `color: var(--cta)`; `.av-lg` 56px/18px; `.av-sm` 32px/11px; neutral variant = `--stone-pale` bg + `--stone` icon (markup L1859). No image-cover variant defined in the doc.

## 4. Icons

- The canonical icon system is **MaterialCommunityIcons (MCI), outline style only** (section title L1729: "Icons — MaterialCommunityIcons"; rule L1996: "Never use emojis in place of system icons: Use standardized vector outline icons from MaterialCommunityIcons").
- In this HTML they are delivered as **inline SVG glyphs** referencing a hidden sprite of 36 `<symbol>` defs (sprite opens L942; `<use href="#i-name"/>`, `viewBox="0 0 24 24"`), not as a webfont. There is **no Material Symbols font import anywhere in the file** — the only font URL is the Inter stylesheet (L7).
- Glyph ids present: `account alert bell briefcase calendar camera camera-plus cellphone check check-circle close close-circle dollar file hammer hardhat home info lightning marker menu message navigate phone plus receipt scan signature star sync truck water wifi wifi-off wrench xero`.
- Naming convention = MCI kebab names (see copy list L1733–1747): `navigation, map-marker, phone, message-text, bell, file-document, currency-usd, check-circle, alert-circle, wifi-off, camera, barcode-scan, sync, signature, xero`. (Web's ligature names like `wifi_off`/`check_circle` are the Material Symbols equivalents; mapping exists but differs.)
- Sizing convention from markup: 24px standalone icon-grid/empty-state; 22px list tiles; 18px buttons/notifications; 16px dense buttons; 15px chips; 14px empty-state actions; 13px inline meta; 12px badge micro-icons. Fills: `#fff` on solid buttons, `var(--stone)` ghost, `var(--cta)` accent tiles, `var(--success)`/`var(--warning-text)`/`var(--danger)` semantic badges, `currentColor` where the parent sets color.
- Web current state: Material Symbols Outlined *font* ligatures (`menu calculate verified sync wifi_off check_circle star payments calendar_today assignment_turned_in check`, etc.) loaded from Google Fonts in `app/layout.tsx` L24–27, with the `.material-symbols-outlined` CSS class in `app/globals.css` L140–154. Font-variation `'FILL' 1` star-rating hack in `SocialProof.tsx` L8/L13/… and font sizes via `text-[16px]`/`text-[18px]` arbitrary utilities.

## 5. Current-state gap audit

### 5.1 Root cause — two competing themes

`tradie-mate-web/src/app/globals.css` carries a **Material-3 warm theme** (`@theme` L3–89 + `:root` L91–94: `--color-background: #fcf9f8`, `--foreground: #1c1b1b`, rust `--color-primary: #a5360d` L18, olive `--color-secondary: #3e6a00` L14, teal `--color-tertiary: #006482` L24) **side by side with** a few v2-colored utility classes (`.tradie-card` #EDECEA/.5px #E8E6E0 L102–106, `.hairline-border` L108–110) **and rust re-coloured `.btn-primary`/`.btn-secondary`** (L112–138, #D85A30/#C0481E — rust, not forest green). The v2 spec's CTA is `#2E6B45`; nothing on the landing page except inline `#2E6B45` (TrackPage marker) uses it for buttons. `packages/ui/src/tokens.ts` is a third, half-converted palette (spec-near background/cta, off everywhere else).

### 5.2 Token & utility truth table (globals.css `@theme`)

- **Actively used** (verified class usage across src): `--color-background/on-background/on-surface/on-surface-variant/outline-variant/primary/primary-fixed/secondary/secondary-fixed/tertiary/tertiary-fixed/surface/surface-container/surface-container-low/surface-container-highest`; spacing `gutter-sm/gutter-md/margin-mobile/margin-desktop/touch-target-min`; font-size `body/caption/headline-md/headline-lg/headline-xl/headline-xl-mobile` (with auto-consumed `--font-weight/--line-height/--letter-spacing` companions); `--radius-lg`.
- **Obsolete / unused** (no class references): color `error, error-container, inverse-surface, inverse-on-surface, inverse-primary, on-error, on-error-container, on-primary, on-primary-container, on-primary-fixed, on-primary-fixed-variant, on-secondary, on-secondary-container, on-secondary-fixed, on-secondary-fixed-variant, on-tertiary, on-tertiary-container, on-tertiary-fixed, on-tertiary-fixed-variant, outline, primary-container, primary-fixed-dim, secondary-container, secondary-fixed-dim, surface-bright, surface-container-high, surface-container-lowest, surface-dim, surface-tint, surface-variant, tertiary-container, tertiary-fixed-dim`; `--spacing-unit`; `--radius-default/radius-xl` (radius default may still be consumed by Tailwind's base reset — verify after purge).
- `--font-inter: var(--font-inter)` (L59) is never used as a class; body font comes from `body{font-family:var(--font-inter)}` (L99). Semantic family utilities used in markup — `font-headline-md`, `font-headline-lg`, `font-body`, `font-caption` (~65 occurrences) — have **no `--font-*` token**, i.e. they are inert no-ops; only the `text-*` utilities carry size/weight.
- HTML `color-scheme` is never set and there is no dark variant of any class; the v2 dark tokens (spec §1b) are reachable only via a `data-theme` attribute the web app never sets.

### 5.3 Landing page (`app/page.tsx` L1–25) — composes Navbar, 7 sections, Footer. Per-file gaps:

- **`components/layout/Navbar.tsx`**
  - L5: `bg-surface` = `#fcf9f8` + `border-outline-variant` (M3 warm) — spec wants `var(--bg-elevated) #FFFFFF`/`#E8E6E0` on `#FAFAF8`.
  - L7: brand `font-bold text-primary` — 700 weight (violates max-600 rule) and `#a5360d` rust instead of `--cta`.
  - L12–28: About/Features/Pricing links `href="#"` (dead) and styled `text-on-surface-variant` M3.
  - L29: Download uses rust `.btn-primary` (#D85A30).
  - L31–33: mobile menu button icon-only; **no drawer/panel logic** (spec mobile drawer exists only as a doc concept).
- **`components/layout/Footer.tsx`** — L5 `bg-surface-container-highest` (#eae7e7 M3); L8 brand `font-bold`; all links `href="#"` (L19–36); no app-store links, no `/enterprise`-style marketing links.
- **`components/sections/Hero.tsx`** — L5 `bg-surface`; L8 h1 uses M3 sizes 48/36px weight 500; L11 accent `text-primary` rust; L18–19 buttons `.btn-primary`(#D85A30) + `.btn-secondary`; L22–27 app-store badges: raw black boxes `bg-on-background` + white 10px bold text (custom component, not a spec recipe); L41 decorative `blur-3xl` colored glow (`bg-primary/5 rounded-full blur-3xl`) — violates "no colored blur glow" rule L1992; L33 remote `lh3.googleusercontent.com` image (unauthenticated asset dependency); trust bar icons are Material Symbols `calculate/verified/sync/wifi_off` (L47–63) vs spec MCI `currency-usd/check-circle/sync/wifi-off`; stars/states not badge-ized.
- **`components/sections/Features.tsx`** — three 2-col blocks L5–123: headings `text-headline-lg` (32px — marketing scale, not doc's 28px display), bullet icons Material Symbols `check_circle` in `text-primary`(rust, L20/L26), `text-secondary`(olive, L58/L64) and `text-tertiary`(teal, L96/L102) — three different M3 hues for identical semantics; `.tradie-card` image frames L34/L72/L110; no badge/stat treatment.
- **`components/sections/ProblemSolution.tsx`** — L3 `bg-surface-container-low`; L6/20/34 icon tiles `bg-primary-fixed`(pink #ffdbd0!) + rust icon, `bg-secondary-fixed`(#b7f473) + olive icon, `bg-tertiary-fixed`(#bfe9ff) + teal icon — the M3 fixed-palette "chips" trio, farthest from the v2 stone/green tile pattern (`liico`-style cta-pale 42px, L851).
- **`components/sections/SocialProof.tsx`** — L3 `bg-surface-container`; L7–35 hard-coded star colour `text-[#FACC15]` ×5 + inline `fontVariationSettings: "'FILL' 1"` (star rating is the *one* place spec tolerates filled glyphs — but colour should be defined as a token; #FACC15 is not in the v2 palette at all).
- **`components/sections/Integrations.tsx`** — L3 `border-outline-variant`; L5–11 logo strip is plain bold text wordmarks (`font-bold text-headline-md`), `opacity-50 grayscale` L4; no spec pattern exists for this (acceptable as marketing treatment, but colour/weight clash).
- **`components/sections/Pricing.tsx`** — L10–11 cards `.tradie-card` (#EDECEA — lighter than spec `--bg-elevated` #FFFFFF card); L43 Pro card `border-primary border-2` rust border; L44–46 "Most Popular" pill `bg-primary text-white text-[10px] font-bold uppercase` (rust + 700 weight + arbitrary text size); L14/L49 `text-4xl font-bold` (700); price check icons switch hue by tier (L23 vs L58 — success-green semantics missing: spec `--success` is #5B8E1F).
- **`components/sections/CTA.tsx`** — L3 band `bg-[#a5360d]` **hard-coded rust** (should be `--cta-dark #1F3D2B` forest or similar token); L13 white button `bg-white text-primary font-bold`, L16 ghost `border-white/40` + `h-12 rounded-lg` — a third bespoke button style inconsistent with `.btn-primary`; no spec dark-surface pattern exists in v2 docs page.
- **`app/layout.tsx`** — L22 `html` gets no `color-scheme`; L24–27 loads Material Symbols font (keep only if MCI-in-SVG swap is deferred); L29 `body` classes `text-on-surface bg-background` (M3); root `metadata` L12–13 exists, no `themeColor`.
- **`app/globals.css`** L3–89: full obsolete M3 block (see 5.2); L102–138 v2-named classes that are only *partially* v2 (rust buttons); no v2 CSS variables (`--cta`, `--bg-base`, …) are declared anywhere in the web app — v2 recipes (§3) cannot be expressed as-is.

### 5.4 Public sub-pages (client screens) — none render Navbar/Footer; all styling is inline; background comes from root layout (M3 #fcf9f8):

- **`app/enterprise/page.tsx` + `screens/EnterprisePortalPage.tsx`** — inputs L49/L56: inline `border: '0.5px solid #E5E5E0'` (off by 2 steps from `--border #E8E6E0`, and #E5E5E0 is ui-tokens value); `borderRadius: 8` (spec form radius 10); no labels (spec: persistent `.fl` labels); headings raw `<h1>/<h3>` (L42, L72) browser-default sizes/weights; StatusBadge `variant="info"` L77 (below); AppButton L58 (below).
- **`app/marketplace/page.tsx` + `screens/MarketplacePage.tsx`** — input L48 same hard-coded `#E5E5E0`; L67 StatusBadge default `neutral`; L50/L68 AppButton; no page chrome.
- **`app/p/[slug]/page.tsx` + `screens/PublicProfilePage.tsx`** — L41–53 `<AppCard>` containing raw `<h1>` and `<p>` (L42–44) with default UA styles — the doc's profile-card typography (18px card title / 14px body / stone captions) is absent; star row L46 is `"★"` unicode inside a StatusBadge (violates icon rule L1996); review cards L60–65 raw text.
- **`app/track/[token]/page.tsx` + `screens/TrackPage.tsx`** — L74 hard-coded `color: '#6B6B66'` (matches ui `textMuted`, not spec `--text-muted #605E58`); L53 marker `#2E6B45` — correctly v2; L76 StatusBadge; L80 AppButton "Refresh"; ETA/plate layout raw `<p>`. No offline/error states beyond query-level EmptyState.
- All screens use raw `<input>`/`<button>`/`<div style>` instead of ui package primitives; the ui package itself (below) is not token-complete enough to restyle via CSS variables (everything is inline hex at build time).

### 5.5 `packages/ui/src` shared components — inline-style equivalents of spec recipes, all off-token or structurally different:

- **`tokens.ts` (L1–13)** vs spec: `textPrimary: '#1A1A18'` → spec `#1A1A1A`; `textMuted: '#6B6B66'` → `#605E58`; `border: '#E5E5E0'` → `#E8E6E0`; `success: '#2E6B45'` → **`#5B8E1F`** (currently identical to `cta` — semantic collision; spec success ≠ cta); `warning: '#BA7517'` → `#B26F12`; `danger: '#C0392B'` → `#D94140`; `info: '#2563EB'` → `#2F7EC9`; `ctaPale: '#E8F2EC'` → `#EAF3DE`. Missing vs spec: bg-surface, border-strong, text-subtle, cta-dark/cta-light, every -pale/-light pair, stone trio, spacing, radii, shadows, fonts, durations, dark set. Export is plain object — **no dark mode, no CSS-variable wiring**.
- **`AppButton.tsx`** — minHeight 44 L10 ✓; but radius 8 (spec `.btn` 10px / `.btn-sm` 8px), padding 10×20 (spec 0×20), `fontWeight: 600` (spec buttons 500), border `0.5px` on secondary (spec `.btn-s` is `1px var(--border)` on `--bg-surface`); `ghost` maps to transparent with **no border** (spec `.btn-g` has `1px solid var(--border)`); primary bg `colors.cta` ✓ #2E6B45; disabled = `opacity 0.6` + `not-allowed` (spec has no disabled recipe); no hover/active transitions (spec L118–123).
- **`AppCard.tsx`** — background `colors.elevated` #FFFFFF ✓, radius 12 (spec card `--r-md` 14px), `0.5px` border (spec 1px), padding 16 ✓ (`--sp4`), **no shadow-card**, no `.card-s` variant.
- **`StatusBadge.tsx`** — outlined pill (`0.5px solid <color>`) radius 8 — spec badges are borderless, radius 999px, *pale background + strong text* (e.g. success = `#EAF3DE` bg + `#5B8E1F` text); fontSize 12/600 vs spec 11/500; `neutral` = `textMuted` border (spec stone-pale/stone).
- **`EmptyState.tsx`** — centered text only, `colors.textMuted`; spec: elevated card, `1px dashed var(--border-strong)`, `--r-lg` 18px, 52px surface icon circle, 15/600 title, 12.5 stone desc, CTA. Used as the **loading** state in 3 screens (PublicProfile L36, Track L63–64, Enterprise L66, Marketplace L56) — no spinner/skeleton exists (`tm-skeleton` L683–701 unused).
- **`MapPanel.tsx`** — background `colors.ctaPale` #E8F2EC (off-spec tint), `0.5px` border, radius 12.
- **`index.ts`** — no per-component exports of recipes like Chips/Avatar/Input; consumers get inline styles only.

### 5.6 Cross-cutting

- **Weight 700** (`font-bold`) used 14× across src (Navbar L7; Footer L8; Hero L22/25; Integrations L5–11; Pricing L14/44/49; CTA L13/16) — spec max is 600.
- **Icons**: Material Symbols font (3 requests total incl. Inter) vs spec single Inter URL + inline MCI SVGs; no icon at 12px badge size anywhere; star unicode `'★'.repeat` in PublicProfilePage L61.
- **Light/dark**: v2 dark tokens exist (spec §1b) but are preview-only by design; spec mandates `color-scheme: light`. Current web has neither a `color-scheme` nor *any* variable-driven dark support, so "missing dark support" is a parity gap only if product owners opt into the dark-preview mode (needs a decision).
- **Consistency**: 4 distinct button recipes coexist (`.btn-primary` rust, CTA-section bespoke, ui `AppButton`, plain `<button>` in Navbar L29-33 & Pricing), 3 heading systems (M3 48/32/20 + arbitrary `text-4xl` + UA defaults on screens), 2+ border systems (0.5px everywhere vs spec 1px `--border`), 3 icon sets (Material Symbols, ★, none).
- **Wiring gaps**: marketing Navbar/Footer not used on the four functional routes; no cross-links from landing to /marketplace /enterprise /p/[slug]; pages lack per-route `metadata` (layout L12 default title for all); no focus-visible treatment anywhere (spec defines none globally either, but inputs should get the cta ring); accessibility: buttons without `aria-label` in Navbar L31, icon-only usages.
- **Not gaps** (spec-correct already): TrackPage map marker `#2E6B45`; `.tradie-card` geometry (radius 12 ≈ card-md; #EDECEA matches `--bg-surface` semantics when used as a *surface* card); MapPanel radius; ui background/elevated/cta values; copy ("Australian Owned. ABN…") tone; Inter usage in layout L6–9.

## 7. Recommended execution order

1. Replace `packages/ui/src/tokens.ts` with the full v2 token set (§1a light + §1b dark as a `dark` export), correcting every off value (§5.5); keep field names camelCased, add `surface`, `borderStrong`, `textSubtle`, `ctaDark/ctaLight`, `successPale`, `stone*`, radii/spacing/shadow/fonts.
2. Rewrite `tradie-mate-web/src/app/globals.css`: delete the M3 `@theme` colour block (keep only tokens in actual use per §5.2 truth table), declare real `:root` CSS variables from §1a verbatim, and purge the rust `.btn-primary/.btn-secondary` rules.
3. Add Tailwind-v4 theme mappings `--color-cta/-cta-dark/-cta-light/-cta-pale/…`, `--radius-sm/md/lg`, `--font-*` semantic families (`font-body`, `font-headline-md/…` so the ~65 no-op classes start working), `--text-*` scale from §2, and set `color-scheme: light` on `:root`/`html`.
4. `app/layout.tsx`: drop the Material Symbols stylesheet (L24–27) once icons are swapped (§7 step 7); body classes → `bg-bg-base text-text-primary` equivalents.
5. Port spec recipes as CSS classes in globals.css (`.btn-*`, `.badge *`, `.card`, `.input`, `.chip`, `.li`, `.tm-empty-state`, `.av`) per §3 so markup can be updated with recipe fidelity before design-polish.
6. Restyle `packages/ui/src` components against the new tokens (AppButton variants incl. real `.btn-s/.btn-g` borders + hover/active transitions; StatusBadge pale-bg pill redesign; AppCard 1px border + shadow + radius 14; EmptyState dashed-card recipe; MapPanel bg → cta-pale #EAF3DE).
7. Icon system: vendor the 36 MCI outline SVG paths from the design file (L942 sprite) into an `Icon` component (`<svg><use href="#i-…"/></svg>`), map existing ligatures (menu, wifi_off→wifi-off, check_circle→check-circle, payments→currency-usd, calendar_today→calendar, assignment_turned_in→check…) and replace `<span class="material-symbols-outlined">` usages in Navbar/Hero/Features/ProblemSolution/Pricing/SocialProof.
8. Recolour landing: Navbar (brand → `--cta`, 600 weight, real hrefs, working mobile drawer), Footer, Hero CTAs → `.btn-p`/`.btn-o` forest green, remove `blur-3xl` glow (L41).
9. Section-by-section: ProblemSolution tile trio → stone/green cta-pale tiles; Features bullet hues → single `--success`; SocialProof stars → `--warning`-derived token (define `--star` or use `#FACC15`-as-token decision) via CSS not inline FILL hacks; Pricing card borders/pill → cta tokens + weight 500/600.
10. CTA band: `bg-[#a5360d]` (CTA.tsx L3) → forest-green dark surface (`--cta-dark` family) with spec-consistent buttons.
11. Type pass: replace `font-bold` (14×) with 600/500 equivalents from §2; standardise heading classes per section roles.
12. Give the four functional screens shared chrome: wrap in Navbar/Footer (or a minimal bare variant) from layout-level shared component, replacing full-page inline wrappers.
13. Migrate `screens/*.tsx` inline styles to ui package/token values: inputs `#E5E5E0` → `--border`-based (border 1px), `#6B6B66` in TrackPage L74 → `--text-muted`, heading elements → `.fl/.lit/.lia` recipes, EmptyState loading → skeleton recipe.
14. Add per-route `metadata` + `themeColor` (v2 bg-base) to the four public routes and keep root metadata.
15. Dark-preview parity (only if product opts in): expose `[data-theme="dark-preview-only"]` overrides from §1b as a CSS block + `data-theme` toggle component; otherwise pin `color-scheme: light`.
16. Add hover/focus/active states from §3 to all interactive elements (spec transitions + `scale(0.975)` + input focus rings); confirm no `:disabled` recipe needed or add one deliberately.
17. Accessibility pass: aria-labels on icon-only buttons, focus-visible rings on links/buttons, contrast spot-checks of badges (warning-text on warning-pale etc.).
18. Remove `.material-symbols-outlined` CSS (globals.css L140–154) and any obsolete M3 utilities still referenced after step 2 (audit via grep each remaining class).
19. Visual regression: re-verify every hex in `tradie-mate-web/src` and `packages/ui/src` against §1a list (grep for `#[0-9A-Fa-f]{6}`), flagging any survivor (allowlisted: #fff icon fills, map marker if kept).
20. Cross-check the four "loading / empty / error" screen states against the empty-state + skeleton recipes and the map/network bars documented for track flows; sign off vs the design HTML screens (Dashboard/Jobs/Field/Invoices anatomy) where marketing surface intends to mirror product UI.
