import React from 'react'
import ReactTestRenderer, { act } from 'react-test-renderer'
import { I18nextProvider } from 'react-i18next'
import { OtpInput, SegmentedControl, TapToPayStatus, ThemeProvider } from '@tradiemate/ui-native'
import { createI18nInstance } from '../../src/i18n'
import api from '../../src/services/apiService'
import { DashboardScreen } from '../../src/screens/dashboard/DashboardScreen'
import { JobListScreen } from '../../src/screens/jobs/JobListScreen'
import { InvoiceListScreen } from '../../src/screens/invoices/InvoiceListScreen'
import { PaymentScreen } from '../../src/screens/invoices/PaymentScreen'
import { OTPScreen } from '../../src/screens/auth/OTPScreen'

type Renderer = ReactTestRenderer.ReactTestRenderer

let mockNetworkStatus: 'online' | 'offline' | 'syncing' = 'online'
let mockQueue: any[] = []
const mockAddToQueue = jest.fn(() => true)

jest.mock('../../src/services/apiService', () => ({
  __esModule: true,
  default: { get: jest.fn(), post: jest.fn(), patch: jest.fn(), put: jest.fn(), delete: jest.fn() },
  ApiError: class ApiError extends Error {
    status: number
    code?: string
    retryAfter?: number
    constructor(message: string, status = 400, code?: string, retryAfter?: number) {
      super(message)
      this.status = status
      this.code = code
      this.retryAfter = retryAfter
    }
  },
}))
jest.mock('../../src/hooks/useNetworkState', () => ({
  useNetworkState: () => ({ status: mockNetworkStatus, isConnected: mockNetworkStatus !== 'offline' }),
}))
jest.mock('../../src/hooks/useOfflineQueue', () => ({
  useOfflineQueue: () => ({ queue: mockQueue, addToQueue: mockAddToQueue }),
}))
jest.mock('../../src/hooks/useEntitlements', () => ({
  useEntitlements: () => ({ hasEntitlement: () => true, isLimitReached: () => false }),
}))
jest.mock('../../src/store/auth.store', () => ({
  useAuthStore: (selector?: (s: any) => any) => {
    const state = {
      firstName: 'Mia',
      profileContext: { activeProfile: { id: 'p1' } },
      verifyOtp: jest.fn(() => Promise.resolve({ is_new_user: false, tradie_id: 't1' })),
      sendOtp: jest.fn(() => Promise.resolve()),
      isLoading: false,
    }
    return selector ? selector(state) : state
  },
}))
jest.mock('../../src/offline/repositories/jobRepository', () => ({
  saveLocalJobs: jest.fn(() => Promise.resolve()),
  getLocalJobs: jest.fn(() => Promise.resolve([])),
}))
jest.mock('../../src/services/stripeTerminal', () => ({
  terminalSdk: null,
  getConnectionToken: jest.fn(),
  collectTerminalPayment: jest.fn(),
  readPaymentStatus: jest.fn(),
}))

const mockApi = api as unknown as { get: jest.Mock; post: jest.Mock }
const navigation: any = { navigate: jest.fn(), goBack: jest.fn(), popToTop: jest.fn(), canGoBack: () => true, addListener: jest.fn(() => () => {}) }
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

beforeEach(() => {
  jest.clearAllMocks()
  mockNetworkStatus = 'online'
  mockQueue = []
  mockApi.get.mockResolvedValue({ success: true, data: { jobs: [], invoices: [], notifications: [] } })
  mockApi.post.mockResolvedValue({ success: true, data: {} })
})

afterEach(async () => {
  await act(async () => {
    live.forEach((r) => r.unmount())
  })
  live.length = 0
})

describe('ADR-0051 Slice 6', () => {
  it('DashboardScreen renders Offline.dc.html banner and Waiting to sync preview when offline', async () => {
    mockNetworkStatus = 'offline'
    mockQueue = [
      { id: 'q1', action: 'RECORD_CASH_PAYMENT', payload: { invoiceId: 'i1' } },
      { id: 'q2', action: 'SAVE_SIGNATURE', payload: { invoiceId: 'i1' } },
    ]
    const r = await render(<DashboardScreen navigation={navigation} />, 'dark')
    expect(hasText(r, "You're offline")).toBe(true)
    expect(hasText(r, '2 changes will sync')).toBe(true)
    expect(hasText(r, 'Waiting to sync')).toBe(true)
    expect(hasText(r, 'Cash payment')).toBe(true)
  })

  it('JobListScreen uses Jobs.dc.html layout: title "Jobs", Upcoming/Done/All SegmentedControl, and floating + Fab', async () => {
    mockApi.get.mockResolvedValue({
      success: true,
      data: {
        jobs: [
          { id: 'j1', title: 'Blocked drain', address: '14 Cleveland St', customerName: 'Sarah K.', status: 'UPCOMING', scheduledAt: new Date().toISOString() },
          { id: 'j2', title: 'Old tap fix', address: '9 Main St', customerName: 'Mark T.', status: 'COMPLETED', scheduledAt: new Date(Date.now() - 86400000).toISOString() },
        ],
      },
    })
    const r = await render(<JobListScreen navigation={navigation} />)
    expect(texts(r)).toContain('Jobs')
    const seg = r.root.findByType(SegmentedControl)
    expect(seg.props.options.map((o: any) => o.label)).toEqual(['Upcoming', 'Done', 'All'])
    // Upcoming selected by default
    expect(hasText(r, 'Blocked drain')).toBe(true)
    expect(hasText(r, 'Old tap fix')).toBe(false)

    await act(async () => {
      seg.props.onChange('done')
    })
    expect(hasText(r, 'Old tap fix')).toBe(true)
    expect(hasText(r, 'Blocked drain')).toBe(false)
  })

  it('InvoiceListScreen uses Invoices.dc.html layout: 2-col summary (To collect / Paid) and Unpaid/Paid/Drafts SegmentedControl', async () => {
    mockApi.get.mockResolvedValue({
      success: true,
      data: {
        invoices: [
          { id: 'i1', invoiceNumber: 'INV-0001', status: 'SENT', totalCents: 20000, jobId: null, createdAt: new Date().toISOString(), dueAt: null, paidAt: null },
          { id: 'i2', invoiceNumber: 'INV-0002', status: 'PAID', totalCents: 50000, jobId: null, createdAt: new Date().toISOString(), dueAt: null, paidAt: new Date().toISOString() },
          { id: 'i3', invoiceNumber: 'INV-0003', status: 'DRAFT', totalCents: 10000, jobId: null, createdAt: new Date().toISOString(), dueAt: null, paidAt: null },
        ],
      },
    })
    const r = await render(<InvoiceListScreen navigation={navigation} />)
    expect(hasText(r, 'To collect')).toBe(true)
    const seg = r.root.findByType(SegmentedControl)
    expect(seg.props.options.map((o: any) => o.label)).toEqual(['Unpaid', 'Paid', 'Drafts'])
    expect(hasText(r, 'INV-0001')).toBe(true)
    expect(hasText(r, 'INV-0002')).toBe(false)

    await act(async () => {
      seg.props.onChange('paid')
    })
    expect(hasText(r, 'INV-0002')).toBe(true)
    expect(hasText(r, 'INV-0001')).toBe(false)
  })

  it('PaymentScreen renders TapToPayStatus and CashPaid receipt breakdown on cash payment', async () => {
    const r = await render(
      <PaymentScreen route={{ params: { invoiceId: 'i1', amountCents: 28600 } }} navigation={navigation} />,
    )
    expect(r.root.findAllByType(TapToPayStatus).length).toBe(1)

    const cashBtn = r.root.findAll(
      (n) => n.props.accessibilityRole === 'button' && n.props.accessibilityLabel === 'Record cash payment',
    )[0]
    await act(async () => {
      await cashBtn.props.onPress()
    })
    expect(hasText(r, 'Paid in cash')).toBe(true)
    expect(hasText(r, 'Cash received')).toBe(true)
    expect(hasText(r, 'GST included')).toBe(true)
    expect(hasText(r, '$26.00')).toBe(true)
    expect(hasText(r, '$0.00')).toBe(true)
    expect(hasText(r, 'Earnings and tax report')).toBe(true)
  })

  it('OTPScreen renders 6-box OtpInput and NavHeader back button', async () => {
    const r = await render(
      <OTPScreen route={{ params: { phone: '+61412345678' } }} navigation={navigation} />,
    )
    expect(r.root.findAllByType(OtpInput).length).toBe(1)
    expect(r.root.findAll((n) => n.props.accessibilityLabel === 'Back').length).toBeGreaterThan(0)
  })
})
