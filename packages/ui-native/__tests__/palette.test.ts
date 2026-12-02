import fs from 'node:fs'
import path from 'node:path'
import { lightPalette, darkPalette, palettes, type Palette } from '../src'

// Source of truth: docs/design/design-rules.json v2.2.
// Every palette key must map to a colors.core key (dark per the darkMode rules).
const rules = JSON.parse(
  fs.readFileSync(path.resolve(__dirname, '../../../docs/design/design-rules.json'), 'utf8'),
)
const core: Record<string, string> = rules.colors.core

const LIGHT_MAP: Record<keyof Palette, string> = {
  bg: 'canvas',
  surface: 'white',
  fill: 'fill',
  fillButton: 'fillButton',
  fillSoft: 'fillSoft',
  segmentSelected: 'white',
  text: 'ink',
  textMuted: 'muted',
  textSubtle: 'subtle',
  hairline: 'hairline',
  hairlineStrong: 'hairlineStrong',
  hairlineOnFill: 'hairlineOnFill',
  track: 'track',
  accent: 'cta',
  onAccent: 'white',
  accentText: 'cta',
  positiveDot: 'cta',
  warnText: 'warnText',
  warnDot: 'warnDot',
  dangerText: 'dangerText',
  dangerDot: 'dangerDot',
  neutralDot: 'neutralDot',
  ctaTint: 'ctaTint',
  ctaTintText: 'ctaTintText',
  warnTint: 'warnTint',
  dangerTint: 'dangerTint',
  chartBar: 'chartBar',
  chartBarActive: 'cta',
  chartBarEmpty: 'track',
  inverse: 'ink',
  onInverse: 'white',
  fabBg: 'cta',
  fabFg: 'white',
  avatarStrongBg: 'ink',
  avatarStrongFg: 'white',
  knob: 'white',
  ink: 'ink',
}

// darkMode rule: dark* colours only, plus #2E6B45 for primary buttons;
// tints become darkFill, dangerDot -> darkDanger, neutralDot -> darkMuted,
// hairlineOnFill -> darkTrack, charts inactive cta / current darkGreen.
const DARK_MAP: Record<keyof Palette, string> = {
  bg: 'darkCanvas',
  surface: 'darkSurface',
  fill: 'darkFill',
  fillButton: 'darkFill',
  fillSoft: 'darkSurface',
  segmentSelected: 'darkFill',
  text: 'darkText',
  textMuted: 'darkMuted',
  textSubtle: 'darkMuted',
  hairline: 'darkHairline',
  hairlineStrong: 'darkTrack',
  hairlineOnFill: 'darkTrack',
  track: 'darkTrack',
  accent: 'cta',
  onAccent: 'white',
  accentText: 'darkGreen',
  positiveDot: 'darkGreen',
  warnText: 'darkWarn',
  warnDot: 'darkWarn',
  dangerText: 'darkDanger',
  dangerDot: 'darkDanger',
  neutralDot: 'darkMuted',
  ctaTint: 'darkFill',
  ctaTintText: 'darkGreen',
  warnTint: 'darkFill',
  dangerTint: 'darkFill',
  chartBar: 'cta',
  chartBarActive: 'darkGreen',
  chartBarEmpty: 'darkTrack',
  inverse: 'darkText',
  onInverse: 'darkCanvas',
  fabBg: 'darkFill',
  fabFg: 'darkText',
  avatarStrongBg: 'darkFill',
  avatarStrongFg: 'darkText',
  knob: 'white',
  ink: 'darkText',
}

describe('palette vs docs/design/design-rules.json v2.2', () => {
  it('is the expected rules version', () => {
    expect(rules.version).toBe('2.2')
  })

  it.each(Object.entries(LIGHT_MAP))('light.%s = core.%s', (key, coreKey) => {
    expect(lightPalette[key as keyof Palette].toUpperCase()).toBe(core[coreKey].toUpperCase())
  })

  it.each(Object.entries(DARK_MAP))('dark.%s = core.%s', (key, coreKey) => {
    expect(darkPalette[key as keyof Palette].toUpperCase()).toBe(core[coreKey].toUpperCase())
  })

  it('covers every palette key (no unmapped drift)', () => {
    const keys = Object.keys(lightPalette) as Array<keyof Palette>
    expect(Object.keys(LIGHT_MAP).sort()).toEqual(keys.sort())
    expect(Object.keys(DARK_MAP).sort()).toEqual(keys.sort())
    expect(palettes.light).toBe(lightPalette)
    expect(palettes.dark).toBe(darkPalette)
  })
})