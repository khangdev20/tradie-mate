import { lightPalette } from '../src'
// Test-only import of the web tokens (plain constants). The package src itself
// must never import @tradiemate/ui — enforced by eslint.config.boundaries.mjs.
import { colors as web } from '../../ui/src/tokens'

// Shared keys between the web and native design systems (spec §5).
const SHARED: Array<[string, string, string]> = [
  ['canvas', lightPalette.bg, web.base],
  ['canvas alias', lightPalette.bg, web.background],
  ['ink', lightPalette.text, web.textPrimary],
  ['muted', lightPalette.textMuted, web.textMuted],
  ['subtle', lightPalette.textSubtle, web.textSubtle],
  ['CTA', lightPalette.accent, web.cta],
  ['on CTA', lightPalette.onAccent, web.onCta],
  ['CTA tint text', lightPalette.ctaTintText, web.ctaDark],
  ['warning text', lightPalette.warnText, web.warningText],
  ['danger dot', lightPalette.dangerDot, web.danger],
  ['danger tint', lightPalette.dangerTint, web.dangerPale],
  ['hairline', lightPalette.hairline, web.border],
]

describe('web parity (packages/ui/src/tokens.ts shared keys)', () => {
  it.each(SHARED)('%s matches', (_name, native, webValue) => {
    expect(native.toUpperCase()).toBe(webValue.toUpperCase())
  })
})