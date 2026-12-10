import React from 'react'
import { StyleSheet } from 'react-native'
import ReactTestRenderer, { act } from 'react-test-renderer'
import { I18nextProvider } from 'react-i18next'
import { ThemeProvider, darkPalette } from '@tradiemate/ui-native'
import { createI18nInstance } from '../../src/i18n'
import api from '../../src/services/apiService'
import { LanguageScreen } from '../../src/screens/settings/LanguageScreen'
import { CalendarScreen } from '../../src/screens/calendar/CalendarScreen'
import { TeamScreen } from '../../src/screens/team/TeamScreen'
import { SuppliesScreen } from '../../src/screens/supplies/SuppliesScreen'
import { ReviewsScreen } from '../../src/screens/reviews/ReviewsScreen'
import { SyncIndicator } from '../../src/components/shared/SyncIndicator'

type Renderer = ReactTestRenderer.ReactTestRenderer

jest.mock('../../src/services/apiService', () => ({
  __esModule: true,
  default: { get: jest.fn(), post: jest.fn(), patch: jest.fn(), put: jest.fn(), delete: jest.fn() },
}))
jest.mock('../../src/services/analytics', () => ({ trackEvent: jest.fn() }))
jest.mock('@react-native-community/geolocation', () => ({
  __esModule: true,
  default: {
    getCurrentPosition: (success: (p: unknown) => void) =>
      success({ coords: { latitude: -27.4698, longitude: 153.0251 } }),
  },
}))

const mockApi = api as unknown as { get: jest.Mock; post: jest.Mock; patch: jest.Mock }
const navigation = { navigate: jest.fn(), goBack: jest.fn() }
const live: Renderer[] = []
const i18n = createI18nInstance()

async function renderDark(node: React.ReactElement): Promise<Renderer> {
  let r: Renderer
  await act(async () => {
    r = ReactTestRenderer.create(
      <I18nextProvider i18n={i18n}>
        <ThemeProvider scheme="dark">{node}</ThemeProvider>
      </I18nextProvider>,
    )
  })
  live.push(r!)
  return r!
}

function hasBackgroundColor(r: Renderer, hex: string): boolean {
  return r.root.findAll((n) => {
    const flat = StyleSheet.flatten(n.props.style)
    return flat && typeof flat.backgroundColor === 'string' && flat.backgroundColor.toLowerCase() === hex.toLowerCase()
  }).length > 0
}

beforeEach(() => {
  jest.clearAllMocks()
  mockApi.get.mockResolvedValue({ success: true, data: { jobs: [], members: [], suppliers: [], reviews: [] } })
})

afterEach(async () => {
  await act(async () => {
    live.forEach((r) => r.unmount())
  })
  live.length = 0
})

describe('ADR-0051 Slice 4: Remaining screens adopt Dark Mode tokens', () => {
  it.each([
    ['LanguageScreen', <LanguageScreen navigation={navigation} />],
    ['CalendarScreen', <CalendarScreen navigation={navigation} />],
    ['TeamScreen', <TeamScreen navigation={navigation} />],
    ['SuppliesScreen', <SuppliesScreen navigation={navigation} />],
    ['ReviewsScreen', <ReviewsScreen navigation={navigation} />],
  ])('%s renders with dark bg (%s) instead of hardcoded light bg', async (_name, element) => {
    const r = await renderDark(element)
    expect(hasBackgroundColor(r, darkPalette.bg)).toBe(true)
    expect(hasBackgroundColor(r, '#FAFAF8')).toBe(false)
  })

  it('SyncIndicator uses dark fill surface in dark mode', async () => {
    const r = await renderDark(<SyncIndicator status="online" queuedCount={0} />)
    expect(hasBackgroundColor(r, darkPalette.fill)).toBe(true)
  })
})
