// Non-colour design tokens. Source: design/design-rules.json (v2.2).
import type { TextStyle } from 'react-native'

type TypeStyle = Pick<TextStyle, 'fontSize' | 'lineHeight' | 'fontWeight' | 'letterSpacing'>

/**
 * Type scale taken from the Claude Design artboards (Inter 400/500/600).
 * Inter is not bundled yet, so the platform font is used until it is.
 */
export const type = {
  /** Hero money on Earnings / Collect payment */
  display: { fontSize: 48, lineHeight: 54, fontWeight: '600', letterSpacing: -1.6 },
  /** Next job time, invoice total, readiness count */
  hero: { fontSize: 40, lineHeight: 46, fontWeight: '600', letterSpacing: -1.2 },
  /** Sign-in question */
  titleLg: { fontSize: 36, lineHeight: 42, fontWeight: '600', letterSpacing: -1 },
  /** Screen title */
  title: { fontSize: 28, lineHeight: 34, fontWeight: '600', letterSpacing: -0.6 },
  /** TapToPay headline */
  heading: { fontSize: 24, lineHeight: 30, fontWeight: '600', letterSpacing: -0.4 },
  /** Stat value / summary amount */
  stat: { fontSize: 22, lineHeight: 28, fontWeight: '600', letterSpacing: -0.4 },
  /** Card heading */
  subtitle: { fontSize: 20, lineHeight: 26, fontWeight: '600', letterSpacing: -0.3 },
  /** Job title inside a card */
  headline: { fontSize: 18, lineHeight: 24, fontWeight: '500', letterSpacing: 0 },
  /** Navigation header title, line-item name */
  navTitle: { fontSize: 17, lineHeight: 22, fontWeight: '600', letterSpacing: -0.2 },
  /** Primary button label */
  button: { fontSize: 17, lineHeight: 22, fontWeight: '500', letterSpacing: 0 },
  bodyStrong: { fontSize: 16, lineHeight: 22, fontWeight: '500', letterSpacing: 0 },
  body: { fontSize: 16, lineHeight: 24, fontWeight: '400', letterSpacing: 0 },
  bodySm: { fontSize: 15, lineHeight: 22, fontWeight: '400', letterSpacing: 0 },
  label: { fontSize: 14, lineHeight: 20, fontWeight: '400', letterSpacing: 0 },
  caption: { fontSize: 13, lineHeight: 18, fontWeight: '400', letterSpacing: 0 },
  micro: { fontSize: 12, lineHeight: 16, fontWeight: '500', letterSpacing: 0 },
} satisfies Record<string, TypeStyle>

export type TypeVariant = keyof typeof type

export const radius = {
  segment: 10,
  control: 12,
  segmentTrack: 14,
  card: 16,
  bubble: 18,
  panel: 20,
  pill: 999,
} as const

export const space = {
  xxs: 2,
  xs: 4,
  s: 8,
  sm: 12,
  m: 16,
  ml: 20,
  l: 24,
  xl: 28,
  xxl: 32,
} as const

export const size = {
  /** Minimum touch target */
  touch: 44,
  buttonLg: 56,
  buttonMd: 52,
  buttonSm: 44,
  fab: 56,
  row: 60,
  rowLg: 72,
  tabBar: 60,
  /** Navigation header height below the status bar inset */
  header: 56,
  screenPadding: 24,
  icon: 24,
  dot: 7,
} as const
