import React from 'react'
import ReactTestRenderer, { act } from 'react-test-renderer'
import { ThemeProvider } from '@tradiemate/ui-native'
import { SyncHealthScreen } from '../../../src/screens/settings/SyncHealthScreen'
import { ABNScreen } from '../../../src/screens/auth/ABNScreen'
import { IntegrationsScreen } from '../../../src/screens/integrations/IntegrationsScreen'
import { ProfileScreen } from '../../../src/screens/profile/ProfileScreen'
import { VoiceAgentScreen } from '../../../src/screens/voice-agent/VoiceAgentScreen'
import { QuickJobScreen } from '../../../src/screens/jobs/QuickJobScreen'

type Renderer = ReactTestRenderer.ReactTestRenderer

jest.mock('../../../src/services/apiService', () => ({
  __esModule: true,
  ApiError: class ApiError extends Error {},
  default: {
    get: jest.fn((url: string) => {
      if (url === '/billing/plans') {
        return Promise.resolve({
          success: true,
          data: {
            plans: [
              { code: 'FREE', displayName: 'Free', priceCents: 0, currency: 'AUD', billingInterval: 'MONTH', features: ['10 jobs/mo'] },
              { code: 'SOLO', displayName: 'Solo', priceCents: 1900, currency: 'AUD', billingInterval: 'MONTH', features: ['Unlimited jobs'] },
            ],
          },
        })
      }
      if (url === '/integrations/xero/status') {
        return Promise.resolve({ success: true, data: { isConnected: false } })
      }
      if (url === '/voice-agent/config') {
        return Promise.resolve({ success: true, data: { isEnabled: false, callScript: '', disclosureText: '' } })
      }
      if (url === '/onboarding/status') {
        return Promise.resolve({ success: true, data: { tradie: null } })
      }
      return Promise.resolve({ success: true, data: {} })
    }),
    post: jest.fn(() => Promise.resolve({ success: true, data: {} })),
    put: jest.fn(() => Promise.resolve({ success: true, data: {} })),
    delete: jest.fn(() => Promise.resolve({ success: true, data: {} })),
    patch: jest.fn(() => Promise.resolve({ success: true, data: {} })),
  },
}))

const mockStableQueue: any[] = []
jest.mock('../../../src/hooks/useOfflineQueue', () => ({
  useOfflineQueue: () => ({
    queue: mockStableQueue,
    addToQueue: jest.fn(),
    syncQueue: jest.fn(() => Promise.resolve({ success: true, syncedCount: 0 })),
    clearQueue: jest.fn(),
    clearAccountQueue: jest.fn(),
  }),
}))

jest.mock('../../../src/hooks/useNetworkState', () => ({
  useNetworkState: () => ({ status: 'online', isConnected: true }),
}))

jest.mock('../../../src/hooks/useEntitlements', () => ({
  useEntitlements: () => ({
    isLimitReached: () => false,
    getEntitlement: (key: string) => (key === 'maxJobsPerMonth' || key === 'maxInvoicesPerMonth' ? 10 : false),
    subscription: {
      planCode: 'SOLO',
      status: 'TRIALING',
      currentPeriodEnd: new Date().toISOString(),
      usage: { jobsCreated: 2, invoicesCreated: 1 },
    },
  }),
}))

jest.mock('../../../src/store/auth.store', () => {
  const useAuthStore: any = () => ({
    firstName: 'Dave',
    tradieId: 't1',
    logout: jest.fn(),
    isLoading: false,
    submitOnboardingProfile: jest.fn(() => Promise.resolve()),
  })
  useAuthStore.getState = () => ({ tradieId: 't1' })
  return { useAuthStore }
})

jest.mock('../../../src/services/analytics', () => ({ trackEvent: jest.fn() }))

jest.mock('../../../src/components/shared/SyncIndicator', () => ({
  SyncIndicator: () => null,
}))

const navigation = { navigate: jest.fn(), goBack: jest.fn(), canGoBack: () => true }

const live: Renderer[] = []

async function render(node: React.ReactElement): Promise<Renderer> {
  let r: Renderer
  await act(async () => {
    r = ReactTestRenderer.create(node)
  })
  live.push(r!)
  return r!
}

afterEach(async () => {
  await act(async () => {
    live.forEach((r) => r.unmount())
  })
  live.length = 0
})

const collectText = (children: any): string => {
  if (children == null) return ''
  if (typeof children === 'string' || typeof children === 'number') return String(children)
  if (Array.isArray(children)) return children.map(collectText).join('')
  if (children.props) return collectText(children.props.children)
  return ''
}

const hasText = (r: Renderer, text: string) =>
  r.root.findAll((n) => String(n.type) === 'Text').some((n) => collectText(n.props.children).includes(text))

const schemes = ['light', 'dark'] as const

describe('board-less screens migrated to ui-native render in light and dark', () => {
  for (const scheme of schemes) {
    describe(scheme, () => {
      it('SyncHealth', async () => {
        const r = await render(
          <ThemeProvider scheme={scheme}><SyncHealthScreen navigation={navigation} /></ThemeProvider>,
        )
        expect(hasText(r, 'Sync Health')).toBe(true)
        expect(hasText(r, 'All synced')).toBe(true)
        expect(hasText(r, 'Sync Now')).toBe(true)
      })

      it('ABN', async () => {
        const r = await render(
          <ThemeProvider scheme={scheme}><ABNScreen route={{ params: { tradeType: 'OTHER' } }} navigation={navigation} /></ThemeProvider>,
        )
        expect(hasText(r, 'Activate Profile')).toBe(true)
        expect(hasText(r, 'First Name')).toBe(true)
        expect(hasText(r, 'Legal Agreements')).toBe(true)
      })

      it('Integrations', async () => {
        const r = await render(
          <ThemeProvider scheme={scheme}><IntegrationsScreen /></ThemeProvider>,
        )
        expect(hasText(r, 'Integrations')).toBe(true)
        expect(hasText(r, 'Xero Accounting')).toBe(true)
        expect(hasText(r, 'Connect Xero')).toBe(true)
      })

      it('Profile', async () => {
        const r = await render(
          <ThemeProvider scheme={scheme}><ProfileScreen navigation={navigation} /></ThemeProvider>,
        )
        expect(hasText(r, 'Account & Plan')).toBe(true)
        expect(hasText(r, 'Current Plan')).toBe(true)
        expect(hasText(r, 'Upgrade Plan')).toBe(true)
      })

      it('VoiceAgent', async () => {
        const r = await render(
          <ThemeProvider scheme={scheme}><VoiceAgentScreen /></ThemeProvider>,
        )
        expect(hasText(r, 'AI Voice Agent')).toBe(true)
        expect(hasText(r, 'Save settings')).toBe(true)
      })

      it('QuickJob', async () => {
        const r = await render(
          <ThemeProvider scheme={scheme}><QuickJobScreen navigation={navigation} /></ThemeProvider>,
        )
        expect(hasText(r, 'Quick Job')).toBe(true)
        expect(hasText(r, 'Customer Name')).toBe(true)
        expect(hasText(r, 'Add Quick Job')).toBe(true)
      })
    })
  }
})
