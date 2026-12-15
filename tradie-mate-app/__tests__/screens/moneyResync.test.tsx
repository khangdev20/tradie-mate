// ADR-0057 — design re-sync: Invoices, Invoice, Account, Documents, Earnings.
import React from 'react'
import ReactTestRenderer, { act } from 'react-test-renderer'
import { I18nextProvider } from 'react-i18next'
import { subDays } from 'date-fns'
import { ScreenFooter, StatStrip, ThemeProvider } from '@tradiemate/ui-native'
import { createI18nInstance } from '../../src/i18n'
import api from '../../src/services/apiService'
import { InvoiceListScreen } from '../../src/screens/invoices/InvoiceListScreen'
import { InvoiceDetailScreen, invoiceStatusDisplay } from '../../src/screens/invoices/InvoiceDetailScreen'
import { InvoiceScreen } from '../../src/screens/invoices/InvoiceScreen'
import { AccountScreen } from '../../src/screens/profile/AccountScreen'
import { DocumentsScreen } from '../../src/screens/documents/DocumentsScreen'
import { EarningsScreen } from '../../src/screens/earnings/EarningsScreen'

type Renderer = ReactTestRenderer.ReactTestRenderer

jest.mock('../../src/services/apiService', () => ({
  __esModule: true,
  default: { get: jest.fn(), post: jest.fn(), patch: jest.fn(), put: jest.fn(), delete: jest.fn() },
}))
const mockAuthState: Record<string, any> = {
  tradieId: 't1',
  firstName: 'Mia',
  profileContext: {
    account: { id: 't1', firstName: 'Mia', lastName: 'Carter' },
    activeProfile: { id: 'p1', orgId: 'o1', orgName: 'Carter Plumbing & Gas', role: 'owner' },
    profiles: [{ id: 'p1', orgId: 'o1', orgName: 'Carter Plumbing & Gas', role: 'owner' }],
  },
  logout: jest.fn(),
  refreshProfileContext: jest.fn(),
}
jest.mock('../../src/store/auth.store', () => {
  const hook: any = (selector?: (s: any) => any) => (selector ? selector(mockAuthState) : mockAuthState)
  hook.getState = () => mockAuthState
  return { useAuthStore: hook }
})
jest.mock('../../src/hooks/useOfflineQueue', () => ({
  useOfflineQueue: () => ({ queue: [], addToQueue: jest.fn(), syncQueue: jest.fn(), clearAccountQueue: jest.fn() }),
}))
jest.mock('../../src/hooks/useNetworkState', () => ({
  useNetworkState: () => ({ status: 'online', isConnected: true }),
}))
jest.mock('../../src/hooks/useEntitlements', () => ({
  useEntitlements: () => ({ subscription: null, isLimitReached: () => false }),
}))

const mockApi = api as unknown as { get: jest.Mock }
const body = (data: unknown) => Promise.resolve({ success: true, data })

function serve(routes: Record<string, unknown>) {
  mockApi.get.mockImplementation((url: string) => {
    const key = url.split('?')[0]
    return body(key in routes ? routes[key] : {})
  })
}

const navigation = {
  navigate: jest.fn(),
  goBack: jest.fn(),
  addListener: jest.fn(() => () => {}),
}
const i18n = createI18nInstance()
const live: Renderer[] = []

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
  serve({})
})

afterEach(async () => {
  await act(async () => {
    live.forEach((r) => r.unmount())
  })
  live.length = 0
})

const now = new Date()
const invoice = (over: Record<string, unknown> = {}) => ({
  id: 'i1',
  invoiceNumber: 'INV-0042',
  status: 'SENT',
  subtotalCents: 26000,
  gstCents: 2600,
  totalCents: 28600,
  jobId: null,
  createdAt: subDays(now, 10).toISOString(),
  dueAt: null,
  paidAt: null,
  signedAt: null,
  ...over,
})

describe('invoice status words (Invoices.dc.html)', () => {
  it('uses the board copy', () => {
    const today = new Date('2026-12-14T03:00:00.000Z')
    expect(invoiceStatusDisplay({ status: 'OVERDUE', dueAt: '2026-12-11T03:00:00.000Z' }, today)).toEqual({ label: 'Overdue 3 days', tone: 'danger' })
    expect(invoiceStatusDisplay({ status: 'OVERDUE', dueAt: '2026-12-13T03:00:00.000Z' }, today).label).toBe('Overdue 1 day')
    expect(invoiceStatusDisplay({ status: 'OVERDUE', dueAt: null }, today).label).toBe('Overdue')
    expect(invoiceStatusDisplay({ status: 'SENT', dueAt: null }, today)).toEqual({ label: 'Awaiting payment', tone: 'warning' })
    expect(invoiceStatusDisplay({ status: 'PAID', dueAt: null }, today)).toEqual({ label: 'Paid', tone: 'positive' })
    expect(invoiceStatusDisplay({ status: 'DRAFT', dueAt: null }, today)).toEqual({ label: 'Draft', tone: 'neutral' })
  })
})

describe('Invoices list', () => {
  it('collects sent + overdue only and shows money paid since Monday', async () => {
    serve({
      '/invoices': {
        invoices: [
          invoice({ id: 'a', status: 'SENT', totalCents: 10000 }),
          invoice({ id: 'b', status: 'OVERDUE', totalCents: 20000, dueAt: subDays(now, 3).toISOString() }),
          invoice({ id: 'c', status: 'DRAFT', totalCents: 400000 }),
          invoice({ id: 'd', status: 'PAID', totalCents: 5000, paidAt: now.toISOString() }),
          invoice({ id: 'e', status: 'PAID', totalCents: 700000, paidAt: subDays(now, 8).toISOString() }),
        ],
      },
    })
    const r = await render(<InvoiceListScreen navigation={navigation} />)
    expect(mockApi.get).toHaveBeenCalledWith('/invoices?limit=100')
    const strip = r.root.findByType(StatStrip)
    expect(strip.props.order).toBe('labelFirst')
    expect(strip.props.items).toEqual([
      { value: '$300.00', label: 'To collect' },
      { value: '$50.00', label: 'Paid this week' },
    ])
    expect(hasText(r, 'Awaiting payment')).toBe(true)
    expect(hasText(r, 'Overdue 3 days')).toBe(true)
  })
})

describe('Invoice detail', () => {
  const open = (over: Record<string, unknown> = {}) =>
    render(<InvoiceDetailScreen navigation={navigation} route={{ params: { invoice: invoice(over) } }} />)

  it('labels GST (10%) and offers Get signature next to Collect payment when unsigned', async () => {
    const r = await open()
    expect(hasText(r, 'GST (10%)')).toBe(true)
    expect(pressable(r, 'Take payment')).toBeUndefined()
    await act(async () => {
      pressable(r, 'Get signature').props.onPress()
    })
    expect(navigation.navigate).toHaveBeenCalledWith('Signature', { invoiceId: 'i1', amountCents: 28600 })
    await act(async () => {
      pressable(r, 'Collect payment').props.onPress()
    })
    expect(navigation.navigate).toHaveBeenCalledWith('Payment', { invoiceId: 'i1', amountCents: 28600 })
    expect(pressable(r, 'View PDF')).toBeDefined()
    expect(pressable(r, 'Mark INV-0042 as paid')).toBeDefined()
  })

  it('drops Get signature once signed, and both for a paid invoice', async () => {
    const signed = await open({ signedAt: now.toISOString() })
    expect(pressable(signed, 'Get signature')).toBeUndefined()
    expect(pressable(signed, 'Collect payment')).toBeDefined()
    const paid = await open({ status: 'PAID', paidAt: now.toISOString() })
    expect(pressable(paid, 'Get signature')).toBeUndefined()
    expect(pressable(paid, 'Collect payment')).toBeUndefined()
  })

  it('says it syncs to Xero only when Xero is connected', async () => {
    const off = await open()
    expect(mockApi.get).toHaveBeenCalledWith('/integrations/xero/status')
    expect(hasText(off, 'Syncs to Xero when paid')).toBe(false)

    serve({ '/integrations/xero/status': { isConnected: true } })
    const on = await open()
    expect(hasText(on, 'Syncs to Xero when paid')).toBe(true)
  })
})

describe('Invoice builder', () => {
  it('is titled Invoice, shows a 40px total incl. GST and one Create invoice action', async () => {
    const r = await render(<InvoiceScreen navigation={navigation} route={{ params: { jobId: 'j1' } }} />)
    expect(hasText(r, 'Invoice Builder')).toBe(false)
    expect(texts(r)).toContain('Invoice')
    expect(hasText(r, 'TOTAL')).toBe(false)
    expect(texts(r)).toContain('Total')
    expect(hasText(r, 'incl. GST')).toBe(true)
    expect(hasText(r, 'GST (10%)')).toBe(true)
    expect(pressable(r, 'Create invoice')).toBeDefined()
    expect(pressable(r, 'Add item')).toBeDefined()
  })
})

describe('Account', () => {
  beforeEach(() => {
    serve({
      '/onboarding/status': { tradie: { first_name: 'Mia', last_name: 'Carter', trade_type: 'PLUMBER' } },
      '/documents': { documents: [] },
      '/customers': { customers: [{ id: 'c1' }, { id: 'c2' }, { id: 'c3' }] },
    })
  })

  it('puts readiness right under the name as a button, with no chevron row', async () => {
    const r = await render(<AccountScreen navigation={navigation as any} route={{ key: 'p', name: 'ProfileMain' } as any} />)
    const header = r.root.findAll((n) => n.props.accessibilityRole === 'header' && collectText(n.props.children) === 'Mia Carter')
    expect(header.length).toBeGreaterThan(0)
    const readiness = r.root.findAll(
      (n) => n.props.accessibilityRole === 'button' && /ready for jobs/i.test(String(n.props.accessibilityLabel ?? '')),
    )[0]
    expect(readiness).toBeDefined()
    expect(readiness.findAll((n) => n.props.name === 'chevronRight')).toHaveLength(0)
    await act(async () => {
      readiness.props.onPress()
    })
    expect(navigation.navigate).toHaveBeenCalledWith('Readiness')
  })

  it('shows Contact, ABN and the on-app count from dev samples (jest runs as __DEV__)', async () => {
    const r = await render(<AccountScreen navigation={navigation as any} route={{ key: 'p', name: 'ProfileMain' } as any} />, 'dark')
    expect(hasText(r, '3 customers · 3 on the app')).toBe(true)
    expect(hasText(r, 'Contact')).toBe(true)
    expect(hasText(r, '+61 412 345 678')).toBe(true)
    expect(hasText(r, 'Carter Plumbing & Gas')).toBe(true)
    expect(hasText(r, 'ABN 12 345 678 901')).toBe(true)
    // ADR-0051 rows stay
    for (const row of ['Get paid', 'Plan & billing', 'Your website', 'Reviews', 'Integrations', 'Offline sync']) {
      expect(hasText(r, row)).toBe(true)
    }
  })
})

describe('Account in a release build', () => {
  it('hides the sample-only parts', async () => {
    const g = global as any
    const wasDev = g.__DEV__
    g.__DEV__ = false
    try {
      jest.isolateModules(() => {
        const sample = require('../../src/sample/money')
        expect(sample.accountContactSample).toBeUndefined()
        expect(sample.accountAbnSample).toBeUndefined()
        expect(sample.customersOnAppSample).toBeUndefined()
      })
    } finally {
      g.__DEV__ = wasDev
    }
  })
})

describe('Documents', () => {
  it('shows issuer and coverage date, and the footer has no divider', async () => {
    serve({
      '/documents': {
        documents: [
          { id: 'd1', docType: 'TRADE_LICENCE', status: 'VERIFIED', issuingAuthority: 'QBCC', expiresAt: '2027-08-14T00:00:00.000Z', createdAt: '2026-01-01T00:00:00.000Z' },
          { id: 'd2', docType: 'WHITE_CARD', status: 'EXPIRING_SOON', issuingAuthority: null, expiresAt: '2026-12-30T00:00:00.000Z', createdAt: '2026-01-01T00:00:00.000Z' },
        ],
      },
    })
    const r = await render(<DocumentsScreen navigation={navigation} />)
    expect(hasText(r, 'QBCC · to 14 Aug 2027')).toBe(true)
    expect(texts(r)).toContain('to 30 Dec 2026')
    expect(r.root.findByType(ScreenFooter).props.divider).toBeFalsy()
  })
})

describe('Earnings', () => {
  const STATS = { period: 'month', totalEarned: 30800, jobsCount: 1, avgJobValue: 30800, pendingPayout: 28600, chartData: [{ label: '1', amount: 30800 }] }

  it('lists recent paid and awaiting invoices under a baseline chart', async () => {
    serve({
      '/earnings/stats': STATS,
      '/earnings/payouts': { payouts: [] },
      '/invoices': {
        invoices: [
          invoice({ id: 'p', invoiceNumber: 'INV-0040', status: 'PAID', totalCents: 30800, paidAt: now.toISOString() }),
          invoice({ id: 's', invoiceNumber: 'INV-0041', status: 'SENT', totalCents: 28600 }),
          invoice({ id: 'd', invoiceNumber: 'INV-0043', status: 'DRAFT', totalCents: 9900 }),
        ],
      },
    })
    const r = await render(<EarningsScreen navigation={navigation} />)
    expect(r.root.findAll((n) => n.props.testID === 'earnings-chart-baseline').length).toBeGreaterThan(0)
    expect(hasText(r, 'Recent')).toBe(true)
    expect(hasText(r, 'INV-0040')).toBe(true)
    expect(hasText(r, 'INV-0041')).toBe(true)
    expect(hasText(r, 'Awaiting payment')).toBe(true)
    expect(hasText(r, 'INV-0043')).toBe(false)
    // ADR-0051: Pending stat and payouts stay, no invented delta
    expect(hasText(r, 'Pending')).toBe(true)
    expect(hasText(r, 'Payouts')).toBe(true)
  })

  it('hides Recent when there are no invoices', async () => {
    serve({ '/earnings/stats': STATS, '/earnings/payouts': { payouts: [] }, '/invoices': { invoices: [] } })
    const r = await render(<EarningsScreen navigation={navigation} />)
    expect(hasText(r, 'Recent')).toBe(false)
  })
})
