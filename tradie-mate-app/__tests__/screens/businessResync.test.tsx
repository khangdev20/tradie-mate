// ADR-0057 — Settings and Payout setup re-synced to their boards.
import React from 'react'
import { Linking } from 'react-native'
import ReactTestRenderer, { act } from 'react-test-renderer'
import { ScreenFooter, SectionLabel, StatusText, ThemeProvider } from '@tradiemate/ui-native'
import api from '../../src/services/apiService'
import { SettingsScreen } from '../../src/screens/settings/SettingsScreen'
import { PayoutSetupScreen } from '../../src/screens/profile/PayoutSetupScreen'

type Renderer = ReactTestRenderer.ReactTestRenderer

jest.mock('../../src/services/apiService', () => ({
  __esModule: true,
  default: { get: jest.fn(), post: jest.fn() },
}))

const mockApi = api as unknown as { get: jest.Mock; post: jest.Mock }
const body = (data: unknown) => Promise.resolve({ success: true, data })
const navigation = { navigate: jest.fn(), goBack: jest.fn(), addListener: jest.fn(() => jest.fn()) }
const live: Renderer[] = []

async function render(node: React.ReactElement): Promise<Renderer> {
  let r: Renderer
  await act(async () => {
    r = ReactTestRenderer.create(<ThemeProvider scheme="light">{node}</ThemeProvider>)
  })
  live.push(r!)
  return r!
}

const serve = (routes: Record<string, unknown>) =>
  mockApi.get.mockImplementation((url: string) => {
    const key = url.split('?')[0]
    return key in routes ? body(routes[key]) : Promise.reject(new Error('not served'))
  })

const statuses = (r: Renderer) => r.root.findAllByType(StatusText).map((s) => s.props)
const row = (r: Renderer, title: string) =>
  r.root.find((n) => typeof n.type !== 'string' && n.props.title === title && typeof n.props.onPress === 'function')

beforeEach(() => {
  jest.clearAllMocks()
})

afterEach(async () => {
  await act(async () => {
    live.forEach((r) => r.unmount())
  })
  live.length = 0
})

describe('Settings (board re-sync)', () => {
  it('has a footer without a top border', async () => {
    serve({})
    const r = await render(<SettingsScreen navigation={navigation as any} route={{} as any} />)
    expect(r.root.findByType(ScreenFooter).props.divider).toBeFalsy()
  })

  it('shows a connected Xero as a green dot plus "Connected"', async () => {
    serve({ '/integrations/xero/status': { isConnected: true } })
    const r = await render(<SettingsScreen navigation={navigation as any} route={{} as any} />)
    expect(statuses(r)).toEqual([expect.objectContaining({ label: 'Connected', tone: 'positive', emphasis: 'quiet' })])
    expect(row(r, 'Xero').props.accessibilityLabel).toBe('Xero, Connected')
  })

  it('shows no status dot when Xero is not connected', async () => {
    serve({ '/integrations/xero/status': { isConnected: false } })
    const r = await render(<SettingsScreen navigation={navigation as any} route={{} as any} />)
    expect(statuses(r)).toHaveLength(0)
    expect(row(r, 'Xero').props.accessibilityLabel).toBe('Xero, Not connected')
  })
})

describe('Payout setup (board re-sync)', () => {
  const verified = { tradie: { abn_verified: true, abn_verification_status: 'VERIFIED' } }

  it('shows the 3-step checklist with the ABN status from onboarding', async () => {
    serve({ '/onboarding/status': verified })
    const r = await render(<PayoutSetupScreen navigation={navigation as any} route={{} as any} />)
    expect(mockApi.get).toHaveBeenCalledWith('/onboarding/status')
    for (const title of ['Business details', 'Identity check', 'Bank account']) {
      expect(row(r, title).props.chevron).toBe(true)
    }
    expect(row(r, 'Business details').props.accessibilityLabel).toBe('Business details, ABN, Done')
    // Dev build: identity and bank come from src/sample/business.ts.
    expect(statuses(r).map((s) => [s.label, s.tone])).toEqual([
      ['Done', 'positive'],
      ['Done', 'positive'],
      ['To do', 'warning'],
    ])
    await act(async () => {
      row(r, 'Business details').props.onPress()
    })
    expect(navigation.navigate).toHaveBeenCalledWith('Readiness')
  })

  it('marks Business details To do when the ABN is not checked', async () => {
    serve({ '/onboarding/status': { tradie: { abn_verified: false, abn_verification_status: null } } })
    const r = await render(<PayoutSetupScreen navigation={navigation as any} route={{} as any} />)
    expect(row(r, 'Business details').props.accessibilityLabel).toBe('Business details, ABN, To do')
  })

  it('in release shows identity and bank without a status, and no ABN status it could not read', async () => {
    const dev = (global as any).__DEV__
    ;(global as any).__DEV__ = false
    try {
      serve({})
      const r = await render(<PayoutSetupScreen navigation={navigation as any} route={{} as any} />)
      expect(statuses(r)).toHaveLength(0)
      expect(row(r, 'Identity check').props.accessibilityLabel).toBe('Identity check, Driver licence')
      expect(row(r, 'Bank account').props.accessibilityLabel).toBe('Bank account, Add where your payouts go')
    } finally {
      ;(global as any).__DEV__ = dev
    }
  })

  it('opens Stripe from the identity row', async () => {
    serve({ '/onboarding/status': verified })
    mockApi.post.mockImplementation(() => body({ url: 'https://connect.stripe.com/x' }))
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true)
    const r = await render(<PayoutSetupScreen navigation={navigation as any} route={{} as any} />)
    await act(async () => {
      await row(r, 'Identity check').props.onPress()
    })
    expect(mockApi.post).toHaveBeenCalledWith('/earnings/connect-onboarding')
    expect(open).toHaveBeenCalledWith('https://connect.stripe.com/x')
    open.mockRestore()
  })

  it('has a Payouts section heading and a footer without a divider', async () => {
    serve({ '/onboarding/status': verified })
    const r = await render(<PayoutSetupScreen navigation={navigation as any} route={{} as any} />)
    expect(r.root.findAllByType(SectionLabel).map((s) => s.props.label)).toEqual(['Payouts'])
    expect(r.root.findByType(ScreenFooter).props.divider).toBeFalsy()
  })
})
