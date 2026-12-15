import React from 'react'
import ReactTestRenderer, { act } from 'react-test-renderer'
import { Card, ThemeProvider } from '@tradiemate/ui-native'
import api from '../../src/services/apiService'
import { TaxReportScreen } from '../../src/screens/expenses/TaxReportScreen'

type Renderer = ReactTestRenderer.ReactTestRenderer

jest.mock('../../src/services/apiService', () => ({
  __esModule: true,
  default: { get: jest.fn(), post: jest.fn(), delete: jest.fn() },
}))
let mockOnline = true
jest.mock('../../src/hooks/useNetworkState', () => ({
  useNetworkState: () => ({ status: mockOnline ? 'online' : 'offline', isConnected: mockOnline }),
}))
let mockRole: 'owner' | 'manager' | 'tradie' = 'owner'
jest.mock('../../src/store/auth.store', () => ({
  useAuthStore: (select: (s: unknown) => unknown) =>
    select({ profileContext: { activeProfile: { id: 'p1', orgId: 'o1', orgName: 'Dave Plumbing', role: mockRole } } }),
}))

const mockApi = api as unknown as { get: jest.Mock; post: jest.Mock; delete: jest.Mock }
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
const byLabel = (r: Renderer, label: string) =>
  r.root.find((n) => typeof n.type !== 'string' && n.props.accessibilityLabel === label && typeof n.props.onPress === 'function')
const press = async (r: Renderer, label: string) => {
  await act(async () => {
    byLabel(r, label).props.onPress()
  })
}

beforeEach(() => {
  jest.clearAllMocks()
  mockOnline = true
  mockRole = 'owner'
})

afterEach(async () => {
  await act(async () => {
    live.forEach((r) => r.unmount())
  })
  live.length = 0
})

const report = (over: Record<string, unknown> = {}) => ({
  period: 'quarter',
  from: '2026-10-01',
  to: '2026-12-31',
  bas: {
    from: '2026-10-01',
    to: '2026-12-31',
    salesInclGstCents: 1210000,
    gstCollectedCents: 110000,
    gstOnExpensesCents: 20000,
    basGstToPayCents: 90000,
  },
  exclusions: ['Card payments still processing are not included.'],
  empty: false,
  ...over,
})

describe('TaxReportScreen', () => {
  it('shows the four BAS figures for the quarter by default', async () => {
    mockApi.get.mockImplementation(() => body(report()))
    const r = await render(<TaxReportScreen navigation={navigation as any} route={{} as any} />)
    expect(mockApi.get).toHaveBeenCalledWith('/earnings/tax-report?period=quarter')
    for (const text of ['$12,100.00', '$1,100.00', '$200.00', '$900.00', 'GST to pay (BAS estimate)', '1 Oct – 31 Dec 2026']) {
      expect(hasText(r, text)).toBe(true)
    }
    expect(hasText(r, 'Card payments still processing are not included.')).toBe(true)
    expect(hasText(r, 'Guide only, not tax advice.')).toBe(true)
    expect(hasText(r, 'not available yet')).toBe(false)
    expect(texts(r).some((t) => /Xero/i.test(t))).toBe(false)
  })

  it('asks again for the period the owner picks', async () => {
    mockApi.get.mockImplementation(() => body(report()))
    const r = await render(<TaxReportScreen navigation={navigation as any} route={{} as any} />)
    await act(async () => {
      r.root.find((n) => n.props.accessibilityLabel === 'Report period' && typeof n.props.onChange === 'function').props.onChange('month')
    })
    expect(mockApi.get).toHaveBeenLastCalledWith('/earnings/tax-report?period=month')
  })

  it('says so when there is nothing in the period', async () => {
    mockApi.get.mockImplementation(() => body(report({ empty: true, bas: null })))
    const r = await render(<TaxReportScreen navigation={navigation as any} route={{} as any} />)
    expect(hasText(r, 'No paid invoices or expenses in this period')).toBe(true)
    expect(hasText(r, '$900.00')).toBe(false)
  })

  it('explains a 403 in plain words', async () => {
    mockApi.get.mockRejectedValue(Object.assign(new Error('Only the business owner can view tax reports.'), { status: 403 }))
    const r = await render(<TaxReportScreen navigation={navigation as any} route={{} as any} />)
    expect(hasText(r, 'Only the business owner can see the tax report.')).toBe(true)
  })

  it('shows an error with Try again', async () => {
    mockApi.get.mockRejectedValueOnce(new Error('Network Error')).mockImplementation(() => body(report()))
    const r = await render(<TaxReportScreen navigation={navigation as any} route={{} as any} />)
    expect(hasText(r, 'Couldn’t load the tax report')).toBe(true)
    await press(r, 'Try again')
    expect(hasText(r, '$900.00')).toBe(true)
  })

  it('makes no request offline and shows no figures', async () => {
    mockOnline = false
    const r = await render(<TaxReportScreen navigation={navigation as any} route={{} as any} />)
    expect(mockApi.get).not.toHaveBeenCalled()
    expect(hasText(r, 'Connect to see your tax report')).toBe(true)
  })

  it('shows a negative BAS figure as a refund, never "GST to pay -$"', async () => {
    mockApi.get.mockImplementation(() =>
      body(report({ bas: { salesInclGstCents: 0, gstCollectedCents: 0, gstOnExpensesCents: 8910, basGstToPayCents: -8910 } })),
    )
    const r = await render(<TaxReportScreen navigation={navigation as any} route={{} as any} />)
    expect(hasText(r, 'GST refund (BAS estimate)')).toBe(true)
    expect(hasText(r, 'GST to pay')).toBe(false)
    expect(hasText(r, '-$')).toBe(false)
    expect(texts(r).filter((t) => t === '$89.10')).toHaveLength(2)
  })

  it('lays the BAS rows out flat under a section heading (no bordered card)', async () => {
    mockApi.get.mockImplementation(() => body(report()))
    const r = await render(<TaxReportScreen navigation={navigation as any} route={{} as any} />)
    expect(r.root.findAllByType(Card)).toHaveLength(0)
    const headers = r.root.findAll((n) => String(n.type) === 'Text' && n.props.accessibilityRole === 'header').map((n) => collectText(n.props.children))
    expect(headers).toEqual(expect.arrayContaining(['Tax report', 'GST for your BAS', 'Not included']))
    expect(hasText(r, 'This quarter')).toBe(true)
  })

  it('a manager is told only the owner can see it, without a request', async () => {
    mockRole = 'manager'
    const r = await render(<TaxReportScreen navigation={navigation as any} route={{} as any} />)
    expect(mockApi.get).not.toHaveBeenCalled()
    expect(hasText(r, 'Only the business owner can see the tax report.')).toBe(true)
  })
})
