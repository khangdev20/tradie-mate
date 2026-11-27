import React from 'react'
import ReactTestRenderer, { act } from 'react-test-renderer'
import { Text } from 'react-native'
import { ThemeProvider, darkPalette, lightPalette, type Palette } from '../../../src/theme'
import {
  AppText,
  ExpandableOption,
  NumberPad,
  OtpInput,
  SegmentedControl,
  SelectableRow,
  SlideAction,
  SwitchRow,
} from '../../../src/components/ds'
import { DesignCatalogScreen } from '../../../src/screens/dev/DesignCatalogScreen'

type Renderer = ReactTestRenderer.ReactTestRenderer

async function render(node: React.ReactElement): Promise<Renderer> {
  let r: Renderer
  await act(async () => {
    r = ReactTestRenderer.create(node)
  })
  return r!
}

const byLabel = (r: Renderer, label: string) =>
  r.root.find((n) => typeof n.type !== 'string' && n.props?.accessibilityLabel === label && !!n.props?.onPress)

describe('design system catalogue', () => {
  it('renders every component in light and dark', async () => {
    const r = await render(<DesignCatalogScreen />)
    const light = JSON.stringify(r.toJSON())
    expect(light).toContain('Collect payment')
    expect(light).toContain('Police check has expired')
    expect(light).toContain(lightPalette.bg)

    const dark = r.root.find((n) => n.props?.accessibilityLabel === 'Dark' && !!n.props?.onPress)
    await act(async () => dark.props.onPress())
    expect(JSON.stringify(r.toJSON())).toContain(darkPalette.bg)

    await act(async () => r.unmount())
  })
})

describe('theme', () => {
  it('colours text from the active scheme', async () => {
    const r = await render(
      <ThemeProvider scheme="dark">
        <AppText tone="muted">Hello</AppText>
      </ThemeProvider>,
    )
    const style = [r.root.findByType(Text).props.style].flat(Infinity)
    expect(style).toContainEqual({ color: darkPalette.textMuted })
  })
})

describe('controls', () => {
  it('SwitchRow toggles from the whole row and reports checked state', async () => {
    const onChange = jest.fn()
    const r = await render(<SwitchRow title="Add GST to invoices" value={false} onValueChange={onChange} />)
    const row = byLabel(r, 'Add GST to invoices')
    expect(row.props.accessibilityRole).toBe('switch')
    expect(row.props.accessibilityState).toEqual({ checked: false, disabled: false })
    await act(async () => row.props.onPress())
    expect(onChange).toHaveBeenCalledWith(true)
  })

  it('SegmentedControl exposes tabs with selected state', async () => {
    const onChange = jest.fn()
    const r = await render(
      <SegmentedControl
        accessibilityLabel="Period"
        options={[
          { value: 'week', label: 'Week' },
          { value: 'month', label: 'Month' },
        ]}
        value="week"
        onChange={onChange}
      />,
    )
    expect(byLabel(r, 'Week').props.accessibilityState).toEqual({ selected: true })
    expect(byLabel(r, 'Month').props.accessibilityState).toEqual({ selected: false })
    await act(async () => byLabel(r, 'Month').props.onPress())
    expect(onChange).toHaveBeenCalledWith('month')
  })

  it('OtpInput announces progress and NumberPad sends digits and delete', async () => {
    const onDigit = jest.fn()
    const onDelete = jest.fn()
    const r = await render(
      <>
        <OtpInput value="48" />
        <NumberPad onDigit={onDigit} onDelete={onDelete} />
      </>,
    )
    expect(r.root.find((n) => n.props?.accessibilityLabel === 'Code, 2 of 6 digits entered')).toBeTruthy()
    await act(async () => byLabel(r, '7').props.onPress())
    await act(async () => byLabel(r, 'Delete').props.onPress())
    expect(onDigit).toHaveBeenCalledWith('7')
    expect(onDelete).toHaveBeenCalled()
  })

  it('SelectableRow is a checkbox', async () => {
    const onToggle = jest.fn()
    const r = await render(<SelectableRow title="Sarah Kowalski" subtitle="Paddington · 4 jobs" selected onToggle={onToggle} />)
    const row = byLabel(r, 'Sarah Kowalski, Paddington · 4 jobs')
    expect(row.props.accessibilityRole).toBe('checkbox')
    expect(row.props.accessibilityState).toEqual({ checked: true })
    await act(async () => row.props.onPress())
    expect(onToggle).toHaveBeenCalled()
  })

  it('ExpandableOption only shows its panel when expanded', async () => {
    const r = await render(
      <ExpandableOption icon="cash" title="Cash" expanded={false} onToggle={() => {}}>
        <AppText>Panel body</AppText>
      </ExpandableOption>,
    )
    expect(JSON.stringify(r.toJSON())).not.toContain('Panel body')
    expect(byLabel(r, 'Cash').props.accessibilityState).toEqual({ expanded: false })
    await act(async () =>
      r.update(
        <ExpandableOption icon="cash" title="Cash" expanded onToggle={() => {}}>
          <AppText>Panel body</AppText>
        </ExpandableOption>,
      ),
    )
    expect(JSON.stringify(r.toJSON())).toContain('Panel body')
  })

  it('SlideAction completes from the screen-reader activate action', async () => {
    jest.useFakeTimers()
    const onComplete = jest.fn()
    const r = await render(<SlideAction label="Slide to start commute" onComplete={onComplete} />)
    const node = r.root.find((n) => n.props?.accessibilityRole === 'adjustable')
    expect(node.props.accessibilityActions).toEqual([{ name: 'activate' }])
    await act(async () => node.props.onAccessibilityAction({ nativeEvent: { actionName: 'activate' } }))
    expect(onComplete).toHaveBeenCalledTimes(1)
    act(() => jest.runAllTimers())
    jest.useRealTimers()
  })
})

// WCAG 2.x relative luminance contrast — guards the palette against regressions.
function contrast(a: string, b: string): number {
  const lum = (hex: string) => {
    const [r, g, bl] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl
  }
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

describe.each([
  ['light', lightPalette],
  ['dark', darkPalette],
])('%s palette contrast (WCAG AA)', (_name, p: Palette) => {
  const textPairs: Array<[keyof Palette, keyof Palette]> = [
    ['text', 'bg'],
    ['textMuted', 'bg'],
    ['textMuted', 'fill'],
    ['textSubtle', 'bg'],
    ['textSubtle', 'fill'],
    ['accentText', 'bg'],
    ['onAccent', 'accent'],
    ['warnText', 'bg'],
    ['warnText', 'warnTint'],
    ['dangerText', 'bg'],
    ['dangerText', 'dangerTint'],
    ['ctaTintText', 'ctaTint'],
    ['onInverse', 'inverse'],
    ['fabFg', 'fabBg'],
  ]
  it.each(textPairs)('%s on %s ≥ 4.5:1', (fg, bg) => {
    expect(contrast(p[fg], p[bg])).toBeGreaterThanOrEqual(4.5)
  })

  it.each([['positiveDot'], ['warnDot'], ['dangerDot']] as Array<[keyof Palette]>)('%s on bg ≥ 3:1 (non-text)', (dot) => {
    expect(contrast(p[dot], p.bg)).toBeGreaterThanOrEqual(3)
  })
})
