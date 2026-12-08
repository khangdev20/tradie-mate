// WCAG 2.x contrast checks for the mobile palette, shared by the CLI script
// (scripts/check-contrast.mjs) and the Jest test (__tests__/contrast.test.ts).
// Text pairs need >= 4.5:1, meaning-carrying non-text pairs >= 3:1.

function luminance(hex) {
  const [r, g, b] = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

const TEXT_PAIRS = [
  ['text', 'bg'],
  ['text', 'fill'],
  ['text', 'fillSoft'],
  ['text', 'surface'],
  ['textMuted', 'bg'],
  ['textMuted', 'fill'],
  ['textMuted', 'fillSoft'],
  ['textMuted', 'fillButton'],
  ['textSubtle', 'bg'],
  ['textSubtle', 'fill'],
  ['accentText', 'bg'],
  ['accentText', 'fill'],
  ['accentText', 'surface'],
  ['onAccent', 'accent'],
  ['warnText', 'bg'],
  ['warnText', 'fill'],
  ['warnText', 'warnTint'],
  ['dangerText', 'bg'],
  ['dangerText', 'fill'],
  ['dangerText', 'dangerTint'],
  ['ctaTintText', 'ctaTint'],
  ['onInverse', 'inverse'],
  ['fabFg', 'fabBg'],
  ['avatarStrongFg', 'avatarStrongBg'],
]

const NON_TEXT_PAIRS = [
  ['positiveDot', 'bg'],
  ['warnDot', 'bg'],
  ['dangerDot', 'bg'],
  ['accent', 'bg'],
  ['chartBarActive', 'bg'],
  ['inverse', 'bg'],
  // TextField validation border tints (ADR-0034-A1): drawn against the field fill,
  // always paired with helper text. Must be >= 3:1 in both schemes.
  ['positiveDot', 'fill'],
  ['warnDot', 'fill'],
]

// Documented exemptions: pairs below the threshold that do not carry meaning
// on their own. Each is printed as a warning by the CLI script.
const EXEMPTIONS = [
  {
    fg: 'neutralDot',
    bg: 'bg',
    min: 3,
    reason:
      'Decorative to-do dot (2.79:1 light). Always paired with a text label ("To do"); carries no meaning alone (2026-11-28 ADR).',
  },
  {
    fg: 'track',
    bg: 'bg',
    min: 3,
    reason:
      'Switch off-track. State is identified by knob position and the announced checked state, not by the track boundary.',
  },
  {
    fg: 'hairlineStrong',
    bg: 'bg',
    min: 3,
    reason:
      'Unchecked check-circle ring / day-toggle border. State is identified by fill (on = cta/ink) and the announced checked state.',
  },
  {
    fg: 'chartBar',
    bg: 'bg',
    min: 3,
    reason:
      'Inactive chart bars. Data is conveyed by the text labels and the summarising accessibilityLabel; the active bar meets 3:1.',
  },
  {
    fg: 'hairline',
    bg: 'bg',
    min: 3,
    reason: 'Decorative divider, not an essential control boundary.',
  },
  {
    fg: 'accent',
    bg: 'bg',
    min: 3,
    scheme: 'dark',
    reason:
      'Dark primary-button fill vs canvas is 2.95:1. design-rules.json darkMode mandates #2E6B45 for primary buttons; the control is identified by its white label (6.35:1), not its boundary.',
  },
]

function checkPalette(palette, scheme) {
  const failures = []
  const rows = []
  const exempt = []
  const exemptionFor = (fg, bg) =>
    EXEMPTIONS.find((e) => e.fg === fg && e.bg === bg && (!e.scheme || e.scheme === scheme))
  for (const [fg, bg] of TEXT_PAIRS) {
    const ratio = contrast(palette[fg], palette[bg])
    rows.push({ scheme, kind: 'text', fg, bg, ratio, min: 4.5 })
    if (ratio < 4.5) failures.push(`${scheme}: text ${fg} on ${bg} = ${ratio.toFixed(2)} (< 4.5)`)
  }
  for (const [fg, bg] of NON_TEXT_PAIRS) {
    const ratio = contrast(palette[fg], palette[bg])
    const exemption = exemptionFor(fg, bg)
    if (ratio < 3 && exemption) {
      exempt.push({ ...exemption, scheme, ratio })
      continue
    }
    rows.push({ scheme, kind: 'non-text', fg, bg, ratio, min: 3 })
    if (ratio < 3) failures.push(`${scheme}: non-text ${fg} on ${bg} = ${ratio.toFixed(2)} (< 3)`)
  }
  for (const e of EXEMPTIONS) {
    if (e.scheme && e.scheme !== scheme) continue
    if (exempt.some((x) => x.fg === e.fg && x.bg === e.bg)) continue
    exempt.push({ ...e, scheme, ratio: contrast(palette[e.fg], palette[e.bg]) })
  }
  return { failures, rows, exempt }
}

module.exports = { contrast, TEXT_PAIRS, NON_TEXT_PAIRS, EXEMPTIONS, checkPalette }