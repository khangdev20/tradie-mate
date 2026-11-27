// Semantic colour palette for the mobile app.
// Source of truth: design/design-rules.json (v2.2). Every value here maps to a
// `colors.core` key there — keep the two in sync.

export type ColorScheme = 'light' | 'dark'

export interface Palette {
  /** Page background */
  bg: string
  /** Raised plain surface: signature pad, QR card, selected segment */
  surface: string
  /** Card / input / search background */
  fill: string
  /** Secondary button background */
  fillButton: string
  /** Segmented track, scan frame, soft avatar */
  fillSoft: string
  /** Selected segment in a segmented control */
  segmentSelected: string

  text: string
  textMuted: string
  textSubtle: string

  hairline: string
  hairlineStrong: string
  hairlineOnFill: string
  /** Switch off / empty bar */
  track: string

  /** Primary action background (same in both schemes) */
  accent: string
  onAccent: string
  /** Accent used as text or icon colour: links, positive numbers */
  accentText: string

  positiveDot: string
  warnText: string
  warnDot: string
  dangerText: string
  dangerDot: string
  neutralDot: string

  ctaTint: string
  ctaTintText: string
  warnTint: string
  dangerTint: string

  chartBar: string
  chartBarActive: string
  chartBarEmpty: string

  /** Strong neutral: selected chip, on-day, strong avatar */
  inverse: string
  onInverse: string

  fabBg: string
  fabFg: string
  avatarStrongBg: string
  avatarStrongFg: string

  knob: string
  /** Pen colour on the signature pad */
  ink: string
}

export const lightPalette: Palette = {
  bg: '#FAFAF8',
  surface: '#FFFFFF',
  fill: '#F3F2EE',
  fillButton: '#EEEDE8',
  fillSoft: '#F1EFE8',
  segmentSelected: '#FFFFFF',

  text: '#1A1A1A',
  textMuted: '#605E58',
  textSubtle: '#686660',

  hairline: '#E8E6E0',
  hairlineStrong: '#C9C6BD',
  hairlineOnFill: '#DAD7CE',
  track: '#D3D1C7',

  accent: '#2E6B45',
  onAccent: '#FFFFFF',
  accentText: '#2E6B45',

  positiveDot: '#2E6B45',
  warnText: '#8A5203',
  warnDot: '#BA7517',
  dangerText: '#A32B2A',
  dangerDot: '#D94140',
  neutralDot: '#9A978E',

  ctaTint: '#EAF1EC',
  ctaTintText: '#1F3D2B',
  warnTint: '#FBF3E2',
  dangerTint: '#FCEBEB',

  chartBar: '#E3E1DA',
  chartBarActive: '#2E6B45',
  chartBarEmpty: '#D3D1C7',

  inverse: '#1A1A1A',
  onInverse: '#FFFFFF',

  fabBg: '#2E6B45',
  fabFg: '#FFFFFF',
  avatarStrongBg: '#1A1A1A',
  avatarStrongFg: '#FFFFFF',

  knob: '#FFFFFF',
  ink: '#1A1A1A',
}

export const darkPalette: Palette = {
  bg: '#121211',
  surface: '#1C1C1A',
  fill: '#242422',
  fillButton: '#242422',
  fillSoft: '#1C1C1A',
  segmentSelected: '#242422',

  text: '#F2F1EC',
  textMuted: '#A3A19A',
  textSubtle: '#A3A19A',

  hairline: '#2E2E2B',
  hairlineStrong: '#3A3A37',
  hairlineOnFill: '#3A3A37',
  track: '#3A3A37',

  accent: '#2E6B45',
  onAccent: '#FFFFFF',
  accentText: '#6FBF8A',

  positiveDot: '#6FBF8A',
  warnText: '#E0A24A',
  warnDot: '#E0A24A',
  dangerText: '#F08A87',
  dangerDot: '#F08A87',
  neutralDot: '#A3A19A',

  ctaTint: '#242422',
  ctaTintText: '#6FBF8A',
  warnTint: '#242422',
  dangerTint: '#242422',

  chartBar: '#2E6B45',
  chartBarActive: '#6FBF8A',
  chartBarEmpty: '#3A3A37',

  inverse: '#F2F1EC',
  onInverse: '#121211',

  fabBg: '#242422',
  fabFg: '#F2F1EC',
  avatarStrongBg: '#242422',
  avatarStrongFg: '#F2F1EC',

  knob: '#FFFFFF',
  ink: '#F2F1EC',
}

export const palettes: Record<ColorScheme, Palette> = {
  light: lightPalette,
  dark: darkPalette,
}
