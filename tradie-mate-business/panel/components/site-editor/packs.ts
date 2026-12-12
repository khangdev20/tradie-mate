// Runtime copy of the design canvas export (docs/design/site-templates/packs.json).
// It is already in Puck Data shape: one `pages[page] = { root, content[] }` per page.
// Theme + personality tokens are applied to the canvas as CSS variables so every block
// (and the existing @tradiemate/ui primitives) picks up the selected pack's look.
import type { CSSProperties } from "react";
import rawPacks from "./packs.json";

export const PAGE_KEYS = [
  "home",
  "service",
  "suburb",
  "contact",
  "thanks",
  "book",
  "quote",
  "track",
] as const;
export type PackPageKey = (typeof PAGE_KEYS)[number];

export const PAGE_LABELS: Record<PackPageKey, string> = {
  home: "Home",
  service: "Services",
  suburb: "Suburb",
  contact: "Contact",
  thanks: "Thanks",
  book: "Book",
  quote: "Quote",
  track: "Track",
};

/** Pages the canvas marks noindex — quote and track are private links, not public pages. */
export const NOINDEX_PAGES: PackPageKey[] = ["thanks", "quote", "track"];

/** Free at launch (ADR-0019 default); the other nine need a template:<id> entitlement. */
export const FREE_PACK_IDS = ["harbour", "grain", "greenway"] as const;

export type PackTheme = {
  bg: string;
  surface: string;
  card: string;
  ink: string;
  muted: string;
  line: string;
  onBrand: string;
  dark: string;
  onDark: string;
  mutedDark: string;
  lineDark: string;
  cardDark: string;
  ok?: string;
  okDark?: string;
  font: string;
  display: string;
  dWeight: string;
  dTrack: string;
  cardR: string;
  chipR?: string;
  maxW: string;
  brand: string;
  cardStyle?: string;
  density?: number;
  headScale?: number;
  align?: string;
};

export type PackBlock = { type: string; props: Record<string, unknown> };
export type PuckPageData = {
  root: { props: Record<string, unknown> };
  content: PackBlock[];
};

export type TemplatePack = {
  id: string;
  name: string;
  trade: string;
  fonts: string;
  theme: PackTheme;
  radiusByShape: Record<string, string>;
  recipe: Record<string, string>;
  defaults: { buttonShape: string; emergencyBar: boolean; brandSuggestions: string[] };
  pages: Record<PackPageKey, PuckPageData>;
};

const parsed = rawPacks as unknown as { packs: TemplatePack[] };

export const PACKS: TemplatePack[] = parsed.packs;
export const DEFAULT_PACK_ID = "harbour";

export function getPack(id?: string | null): TemplatePack {
  return (
    PACKS.find((pack) => pack.id === id) ??
    PACKS.find((pack) => pack.id === DEFAULT_PACK_ID) ??
    PACKS[0]
  );
}

export function packTierLabel(id: string): string {
  return (FREE_PACK_IDS as readonly string[]).includes(id) ? "Free" : "A$9";
}

export function isFreePack(id: string): boolean {
  return (FREE_PACK_IDS as readonly string[]).includes(id);
}

/** CSS custom properties consumed by every section component. */
export type PackVars = CSSProperties & { [key: `--${string}`]: string };

export function packThemeVars(pack: TemplatePack): PackVars {
  const t = pack.theme;
  return {
    "--tm-canvas": t.bg,
    "--tm-surface": t.card,
    "--tm-fill": t.surface,
    "--tm-fill-soft": t.surface,
    "--tm-ink": t.ink,
    "--tm-muted": t.muted,
    "--tm-subtle": t.muted,
    "--tm-hairline": t.line,
    "--tm-hairline-strong": t.line,
    "--tm-cta": t.brand,
    "--tm-cta-hover": t.brand,
    "--tm-forest": t.dark,
    "--tm-forest-line": t.lineDark,
    "--tm-on-forest-muted": t.mutedDark,
    "--tm-on-forest-icon": t.okDark ?? t.onDark,
    "--st-brand": t.brand,
    "--st-on-brand": t.onBrand,
    "--st-dark": t.dark,
    "--st-on-dark": t.onDark,
    "--st-muted-dark": t.mutedDark,
    "--st-line-dark": t.lineDark,
    "--st-card-dark": t.cardDark,
    "--st-card-r": t.cardR,
    "--st-chip-r": t.chipR ?? t.cardR,
    "--st-max-w": t.maxW,
    "--st-density": String(t.density ?? 1),
    "--st-head-scale": String(t.headScale ?? 1),
    "--st-align": t.align ?? "left",
    "--font": t.font,
    "--st-display-font": t.display,
    "--st-display-weight": t.dWeight,
    "--st-display-tracking": t.dTrack,
    fontFamily: t.font,
  };
}

export function packPageToData(pack: TemplatePack, page: PackPageKey): PuckPageData {
  const source = pack.pages[page];
  return { root: source.root, content: source.content };
}

export function packPagesToData(pack: TemplatePack): Record<PackPageKey, PuckPageData> {
  return PAGE_KEYS.reduce(
    (acc, key) => {
      acc[key] = packPageToData(pack, key);
      return acc;
    },
    {} as Record<PackPageKey, PuckPageData>,
  );
}
