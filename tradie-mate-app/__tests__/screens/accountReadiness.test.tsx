import React from 'react'
import { Alert } from 'react-native'
import ReactTestRenderer, { act } from 'react-test-renderer'
import { I18nextProvider } from 'react-i18next'
import { ThemeProvider } from '@tradiemate/ui-native'
import { createI18nInstance } from '../../src/i18n'
import api from '../../src/services/apiService'
import { AccountScreen } from '../../src/screens/profile/AccountScreen'
import { ReadinessScreen } from '../../src/screens/profile/ReadinessScreen'

type Renderer = ReactTestRenderer.ReactTestRenderer

const mockLogout = jest.fn(() => Promise.resolve())
const mockRefreshProfileContext = jest.fn(() => Promise.resolve())
let mockAuthState: Record<string, any> = {}
let mockQueue: any[] = []
const mockSyncQueue = jest.fn(() => Promise.resolve({ success: true }))
const mockClearAccountQueue = jest.fn()

jest.mock('../../src/services/apiService', () => ({
  __esModule: true,
  default: { get: jest.fn(), post: jest.fn(), patch: jest.fn(), put: jest.fn(), delete: jest.fn() },
}))
jest.mock('../../src/store/auth.store', () => {
  const hook: any = (selector?: (s: any) => any) => (selector ? selector(mockAuthState) : mockAuthState)
  hook.getState = () => mockAuthState
  return { useAuthStore: hook }
})
jest.mock('../../src/hooks/useOfflineQueue', () => ({
  useOfflineQueue: () => ({
    queue: mockQueue,
    syncQueue: mockSyncQueue,
    clearAccountQueue: mockClearAccountQueue,
  }),
}))
jest.mock('../../src/hooks/useEntitlements', () => ({
  useEntitlements: () => ({
    subscription: { planCode: 'SOLO', status: 'ACTIVE', usage: { jobsCreated: 2, invoicesCreated: 1 } },
    getEntitlement: () => 0,
  }),
}))

const mockApi = api as unknown as { get: jest.Mock; post: jest.Mock }
const navigation: any = { navigate: jest.fn(), goBack: jest.fn(), getParent: jest.fn() }
const live: Renderer[] = []
const i18n = createI18nInstance()

async function render(node: React.ReactElement, scheme: 'light' | 'dark' = 'light'): Promise<Renderer> {
  let r: Renderer
  await act(async () => {
    r = ReactTestRenderer.create(
      <I18nextProvider i18n={i18n}>
        <ThemeProvider scheme={scheme}>{node}</ThemeProvider>
      </I18nextProvider>,
    )
  })
  live.push(r!)
  return r!
}

const collectText = (children: any): string => {
  if (children == null) return ''
  if (typeof children === 'string' || typeof children === 'number') return String(children)
  if (Array.isArray(children)) return children.map(collectText).join('')
  if (children.props) return collectText(children.props.children)
  return ''
}
const texts = (r: Renderer) =>
  r.root.findAll((n) => String(n.type) === 'Text').map((n) => collectText(n.props.children))
const hasText = (r: Renderer, text: string) => texts(r).some((t) => t.includes(text))

const pressable = (r: Renderer, name: string) =>
  r.root.findAll(
    (n) =>
      typeof n.props.onPress === 'function' &&
      (n.props.accessibilityLabel === name || n.props.label === name || n.props.title === name),
  )[0]

beforeEach(() => {
  jest.clearAllMocks()
  mockQueue = []
  mockAuthState = {
    tradieId: 't1',
    firstName: 'Mia',
    logout: mockLogout,
    refreshProfileContext: mockRefreshProfileContext,
    profileContext: {
      account: { id: 't1', firstName: 'Mia', lastName: 'Carter' },
      activeProfile: { id: 'p1', orgId: 'o1', orgName: 'Mia Plumbing', role: 'owner', kind: 'personal' },
      profiles: [{ id: 'p1', orgId: 'o1', orgName: 'Mia Plumbing', role: 'owner', kind: 'personal' }],
    },
  }
  mockApi.get.mockImplementation((url: string) => {
    if (url.startsWith('/onboarding/status')) {
      return Promise.resolve({
        success: true,
        data: {
          onboarding_status: 'APPROVED_FOR_BETA',
          tradie: {
            first_name: 'Mia',
            last_name: 'Carter',
            trade_type: 'PLUMBER',
            abn_verified: true,
            abn_verification_status: 'VERIFIED',
            business_name: 'Mia Plumbing',
          },
          documents: [
            { doc_type: 'TRADE_LICENCE', status: 'VERIFIED', expires_at: '2028-08-14T00:00:00.000Z' },
            { doc_type: 'PUBLIC_LIABILITY_INSURANCE', status: 'MISSING' },
          ],
          required_documents: ['TRADE_LICENCE', 'PUBLIC_LIABILITY_INSURANCE'],
          can_access_app: true,
          blockers: ['DOC_PUBLIC_LIABILITY_INSURANCE_MISSING'],
        },
      })
    }
    if (url.startsWith('/documents')) {
      return Promise.resolve({
        success: true,
        data: {
          documents: [
            {
              id: 'd1',
              docType: 'TRADE_LICENCE',
              status: 'VERIFIED',
              expiresAt: '2028-08-14T00:00:00.000Z',
              isExpired: false,
              daysUntilExpiry: 600,
            },
          ],
        },
      })
    }
    if (url.startsWith('/customers')) {
      return Promise.resolve({
        success: true,
        data: { customers: [{ id: 'c1' }, { id: 'c2' }, { id: 'c3' }] },
      })
    }
    return Promise.resolve({ success: true, data: {} })
  })
})

afterEach(async () => {
  await act(async () => {
    live.forEach((r) => r.unmount())
  })
  live.length = 0
})

describe('AccountScreen (ADR-0051 Slice 5)', () => {
  it('renders real account data with zero hardcoded Dave Mitchell mock and navigates to real routes', async () => {
    const r = await render(
      <AccountScreen navigation={navigation} route={{ key: 'p', name: 'ProfileMain' } as any} />,
      'light',
    )
    expect(hasText(r, 'Mia Carter')).toBe(true)
    expect(hasText(r, 'Mia Plumbing')).toBe(true)
    expect(hasText(r, '3 customers')).toBe(true)
    expect(hasText(r, 'Dave Mitchell')).toBe(false)
    // No back button when mounted as ProfileMain tab root
    expect(pressable(r, 'Back')).toBeUndefined()

    const customersRow = pressable(r, 'Customers') ?? r.root.findAll(
      (n) => typeof n.props.onPress === 'function' && String(n.props.accessibilityLabel ?? '').includes('Customers'),
    )[0]
    expect(customersRow).toBeDefined()
    await act(async () => {
      customersRow.props.onPress()
    })
    expect(navigation.navigate).toHaveBeenCalledWith('Customers')

    const signOut = pressable(r, 'Sign out')
    expect(signOut).toBeDefined()
    await act(async () => {
      signOut.props.onPress()
    })
    expect(mockLogout).toHaveBeenCalled()

    const dark = await render(
      <AccountScreen navigation={navigation} route={{ key: 'p', name: 'ProfileMain' } as any} />,
      'dark',
    )
    expect(hasText(dark, 'Mia Carter')).toBe(true)
  })

  it('guards sign-out with Alert when offline queue has pending items', async () => {
    mockQueue = [{ id: 'q1', tradieId: 't1', action: 'CREATE_JOB', payload: {} }]
    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {})
    const r = await render(
      <AccountScreen navigation={navigation} route={{ key: 'p', name: 'ProfileMain' } as any} />,
    )
    await act(async () => {
      pressable(r, 'Sign out').props.onPress()
    })
    expect(alertSpy).toHaveBeenCalled()
    expect(mockLogout).not.toHaveBeenCalled()
    alertSpy.mockRestore()
  })
})

describe('ReadinessScreen (ADR-0051 Slice 5)', () => {
  it('computes checklist from real onboarding + documents APIs with zero hardcoded mock values', async () => {
    const r = await render(
      <ReadinessScreen navigation={navigation} route={{ key: 'r', name: 'Readiness' } as any} />,
      'light',
    )
    expect(hasText(r, '51 824 753 556')).toBe(false)
    expect(hasText(r, 'ABN')).toBe(true)
    expect(hasText(r, 'Trade licence')).toBe(true)
    expect(hasText(r, 'Public liability insurance')).toBe(true)
    expect(hasText(r, '2 of 3 ready')).toBe(true)

    const cta = r.root.findAll(
      (n) => typeof n.props.onPress === 'function' && typeof n.props.label === 'string' && n.props.label.includes('Upload'),
    )[0]
    expect(cta).toBeDefined()
    await act(async () => {
      cta.props.onPress()
    })
    expect(navigation.navigate).toHaveBeenCalledWith('Documents')

    const dark = await render(
      <ReadinessScreen navigation={navigation} route={{ key: 'r', name: 'Readiness' } as any} />,
      'dark',
    )
    expect(hasText(dark, '2 of 3 ready')).toBe(true)
  })

  it('shows error banner when readiness data fails to load', async () => {
    mockApi.get.mockRejectedValue(new Error('Server unreachable'))
    const r = await render(
      <ReadinessScreen navigation={navigation} route={{ key: 'r', name: 'Readiness' } as any} />,
    )
    expect(hasText(r, 'Server unreachable')).toBe(true)
  })
})
