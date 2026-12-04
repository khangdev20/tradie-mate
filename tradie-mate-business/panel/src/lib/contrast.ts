/** Relative luminance helpers for brand colour vs button text (WCAG AA 4.5:1). */

function channel(value: number) {
  const c = value / 255
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
}

export function hexLuminance(hex: string): number | null {
  const m = /^#([0-9a-fA-F]{6})$/.exec(hex.trim())
  if (!m) return null
  const n = Number.parseInt(m[1], 16)
  const r = (n >> 16) & 255
  const g = (n >> 8) & 255
  const b = n & 255
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b)
}

export function contrastRatio(hexA: string, hexB: string): number | null {
  const a = hexLuminance(hexA)
  const b = hexLuminance(hexB)
  if (a == null || b == null) return null
  const lighter = Math.max(a, b)
  const darker = Math.min(a, b)
  return (lighter + 0.05) / (darker + 0.05)
}

/** True when brand fails 4.5:1 against typical white button text. */
export function brandFailsButtonContrast(brandHex: string, onBrand = '#ffffff'): boolean {
  const ratio = contrastRatio(brandHex, onBrand)
  return ratio == null || ratio < 4.5
}
