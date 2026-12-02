# Site templates — design reference

Exported from the design canvas "Thư viện mẫu website cho Tradie" on 2026-12-01. Documentation only: no workspace imports these files. See [ADR-0018](../../decisions/2026-12-01-site-template-presets-import.md) for how they become code.

## What is here

| Files | What they are |
|---|---|
| `Main.dc.html` | Template picker (TradieMate chrome) |
| `Features.dc.html` | Feature map: every customer-facing feature → component → pages → data source |
| 27 component files (`Hero.dc.html`, `PriceList.dc.html`, …) | Shared section components. Each takes `theme`, `tone` (base / surface / dark / brand) and `variant` |
| `<Pack>.dc.html` / `<Pack>Home.dc.html` and `<Pack><Page>.dc.html` | 12 packs × 8 pages: Home, Service, Suburb, Contact, Thanks, Book, Quote, Track |
| `packs.json` | Manifest in Puck Data shape: theme, personality tokens, recipe and `content[]` per page for every pack |
| `canvas.json` | Canvas layout index (only needed to reopen the canvas) |

## Packs

| Pack | Trade | File prefix |
|---|---|---|
| Harbour | Plumber | `Plumber` |
| Live Wire | Electrician | `Electrician` |
| Grain | Carpenter | `Carpenter` |
| Fresh Coat | Painter | `Painter` |
| Greenway | Landscaper | `Landscaper` |
| Summit | Roofer | `Roofer` |
| Cool Air | Air conditioning | `Hvac` |
| Grout & Co. | Tiler | `Tiler` |
| Slab Co. | Concreter | `Concreter` |
| Keyline | Locksmith | `Locksmith` |
| Spruce | Cleaner | `Cleaner` |
| Heritage Brick | Bricklayer | `Bricklayer` |

## Reading a `.dc.html` file

Markup is HTML with `{{holes}}`, `<sc-for>` (loop) and `<sc-if>` (condition); `<dc-import name="X">` mounts `X.dc.html` with the other attributes as props. The `<script type="text/x-dc">` block holds the props schema (`data-props`) and a `renderVals()` that computes values. When porting to React: holes → props, `sc-for` → `.map`, `sc-if` → `&&`, `dc-import` → component.

All names, prices, reviews, plates and licence names are sample data.
