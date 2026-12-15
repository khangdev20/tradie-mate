import React from 'react'
import { Alert } from 'react-native'
import ReactTestRenderer, { act } from 'react-test-renderer'
import { format, subDays } from 'date-fns'
import { Button, ScreenFooter, ThemeProvider } from '@tradiemate/ui-native'
import api from '../../src/services/apiService'
import { ExpensesScreen } from '../../src/screens/expenses/ExpensesScreen'
import { AddExpenseScreen } from '../../src/screens/expenses/AddExpenseScreen'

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

const expense = (over: Record<string, unknown> = {}) => ({
  id: 'e1',
  supplier: 'Bunnings',
  spentOn: '2026-12-08',
  amountCents: 4500,
  gstCents: 409,
  currency: 'AUD',
  jobId: null,
  createdAt: '2026-12-08T01:00:00.000Z',
  updatedAt: '2026-12-08T01:00:00.000Z',
  ...over,
})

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

describe('ExpensesScreen', () => {
  it('lists the expenses the API returns, with GST when there is some', async () => {
    mockApi.get.mockImplementation(() => body({ expenses: [expense()], nextCursor: null }))
    const r = await render(<ExpensesScreen navigation={navigation as any} route={{} as any} />)
    expect(mockApi.get).toHaveBeenCalledWith('/earnings/expenses?limit=25')
    expect(hasText(r, 'Bunnings')).toBe(true)
    expect(hasText(r, '$45.00')).toBe(true)
    expect(hasText(r, 'GST $4.09')).toBe(true)
    expect(hasText(r, 'coming soon')).toBe(false)
  })

  it('shows an empty state with an Add expense action', async () => {
    mockApi.get.mockImplementation(() => body({ expenses: [], nextCursor: null }))
    const r = await render(<ExpensesScreen navigation={navigation as any} route={{} as any} />)
    expect(hasText(r, 'No expenses yet')).toBe(true)
  })

  it('shows an error with Try again when loading fails', async () => {
    mockApi.get.mockRejectedValueOnce(new Error('Network Error')).mockImplementation(() => body({ expenses: [expense()], nextCursor: null }))
    const r = await render(<ExpensesScreen navigation={navigation as any} route={{} as any} />)
    expect(hasText(r, 'Couldn’t load expenses')).toBe(true)
    await press(r, 'Try again')
    expect(hasText(r, 'Bunnings')).toBe(true)
  })

  it('loads more with the next cursor', async () => {
    mockApi.get.mockImplementation((url: string) =>
      url.includes('cursor=c1')
        ? body({ expenses: [expense({ id: 'e2', supplier: 'Reece' })], nextCursor: null })
        : body({ expenses: [expense()], nextCursor: 'c1' }),
    )
    const r = await render(<ExpensesScreen navigation={navigation as any} route={{} as any} />)
    await press(r, 'Load more expenses')
    expect(mockApi.get).toHaveBeenLastCalledWith('/earnings/expenses?limit=25&cursor=c1')
    expect(hasText(r, 'Reece')).toBe(true)
  })

  it('a tradie is told who can record expenses and nothing is fetched', async () => {
    mockRole = 'tradie'
    const r = await render(<ExpensesScreen navigation={navigation as any} route={{} as any} />)
    expect(mockApi.get).not.toHaveBeenCalled()
    expect(hasText(r, 'Only the business owner or a manager can record expenses.')).toBe(true)
  })

  it('shows the Tax report entry to the owner only', async () => {
    mockApi.get.mockImplementation(() => body({ expenses: [], nextCursor: null }))
    const owner = await render(<ExpensesScreen navigation={navigation as any} route={{} as any} />)
    await press(owner, 'Tax report, GST collected and GST on expenses')
    expect(navigation.navigate).toHaveBeenCalledWith('TaxReport')

    mockRole = 'manager'
    const manager = await render(<ExpensesScreen navigation={navigation as any} route={{} as any} />)
    expect(manager.root.findAll((n) => String(n.props.accessibilityLabel).startsWith('Tax report')).length).toBe(0)
  })

  it('deletes only after the named confirmation, then removes the row', async () => {
    mockApi.get.mockImplementation(() => body({ expenses: [expense()], nextCursor: null }))
    mockApi.delete.mockImplementation(() => body({ id: 'e1' }))
    const alert = jest.spyOn(Alert, 'alert')
    const r = await render(<ExpensesScreen navigation={navigation as any} route={{} as any} />)

    await press(r, 'Delete expense from Bunnings, $45.00')
    expect(mockApi.delete).not.toHaveBeenCalled()
    const [title, message, buttons] = alert.mock.calls[0] as any
    expect(title).toBe('Delete expense?')
    expect(message).toContain('Bunnings, $45.00')
    await act(async () => {
      await buttons.find((b: any) => b.text === 'Delete').onPress()
    })
    expect(mockApi.delete).toHaveBeenCalledWith('/earnings/expenses/e1')
    expect(hasText(r, 'Bunnings')).toBe(false)
  })
})

describe('AddExpenseScreen', () => {
  const fill = async (r: Renderer, supplier: string, amount: string) => {
    await act(async () => {
      r.root.find((n) => n.props.label === 'Supplier' && typeof n.props.onChangeText === 'function').props.onChangeText(supplier)
      r.root.find((n) => n.props.accessibilityLabel === 'Amount including GST' && typeof n.props.onChangeText === 'function').props.onChangeText(amount)
    })
  }

  it('will not save until GST is chosen, then posts the exact body with an idempotency key', async () => {
    mockApi.post.mockImplementation(() => body({ expense: expense() }))
    const r = await render(<AddExpenseScreen navigation={navigation as any} route={{} as any} />)
    await fill(r, 'Bunnings', '45.00')

    await press(r, 'Save expense')
    expect(mockApi.post).not.toHaveBeenCalled()
    expect(hasText(r, 'Choose whether GST can be claimed.')).toBe(true)

    await press(r, 'GST can be claimed')
    expect(hasText(r, 'Estimated GST (guide only): $4.09')).toBe(true)
    await press(r, 'Save expense')

    const [url, sent, config] = mockApi.post.mock.calls[0]
    expect(url).toBe('/earnings/expenses')
    expect(sent).toEqual({ supplier: 'Bunnings', spentOn: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/), amountCents: 4500, gstClaimable: true })
    expect(config.headers['Idempotency-Key']).toEqual(expect.any(String))
    expect(navigation.goBack).toHaveBeenCalled()
  })

  it('reuses the same idempotency key when retrying a failed save', async () => {
    mockApi.post.mockRejectedValueOnce(new Error('Network Error')).mockImplementation(() => body({ expense: expense() }))
    const r = await render(<AddExpenseScreen navigation={navigation as any} route={{} as any} />)
    await fill(r, 'Bunnings', '45')
    await press(r, 'No GST to claim')
    await press(r, 'Save expense')
    expect(hasText(r, 'Couldn’t save this expense')).toBe(true)
    await press(r, 'Save expense')

    expect(mockApi.post).toHaveBeenCalledTimes(2)
    expect(mockApi.post.mock.calls[1][1].gstClaimable).toBe(false)
    expect(mockApi.post.mock.calls[0][2].headers['Idempotency-Key']).toBe(mockApi.post.mock.calls[1][2].headers['Idempotency-Key'])
  })

  it('blocks saving offline without calling the API', async () => {
    mockOnline = false
    const r = await render(<AddExpenseScreen navigation={navigation as any} route={{} as any} />)
    await fill(r, 'Bunnings', '45')
    await press(r, 'No GST to claim')
    await press(r, 'Save expense')
    expect(mockApi.post).not.toHaveBeenCalled()
    expect(hasText(r, 'You’re offline. Connect to save this expense.')).toBe(true)
  })

  it('rejects an empty supplier or a zero amount', async () => {
    const r = await render(<AddExpenseScreen navigation={navigation as any} route={{} as any} />)
    await fill(r, '  ', '0')
    await press(r, 'No GST to claim')
    await press(r, 'Save expense')
    expect(mockApi.post).not.toHaveBeenCalled()
    expect(hasText(r, 'Enter the supplier.')).toBe(true)
    expect(hasText(r, 'Enter an amount above $0.')).toBe(true)
  })
})

// ADR-0057: board re-sync (month summary, Tax report card, date order, footer).
describe('ExpensesScreen board re-sync', () => {
  const day = (daysAgo: number) => format(subDays(new Date(), daysAgo), 'yyyy-MM-dd')
  const serve = (expenses: unknown[], taxReport: unknown = { from: '2025-07-01', empty: false, bas: { basGstToPayCents: 335900 } }, nextCursor: string | null = null) =>
    mockApi.get.mockImplementation((url: string) =>
      url.startsWith('/earnings/tax-report') ? body(taxReport) : body({ expenses, nextCursor }),
    )

  it('sorts by spend date, newest first, with the board date format', async () => {
    serve([
      expense({ id: 'a', supplier: 'Older', spentOn: day(3), createdAt: '2026-12-09T00:00:00.000Z' }),
      expense({ id: 'b', supplier: 'Newer', spentOn: day(0), createdAt: '2026-12-01T00:00:00.000Z' }),
    ])
    const r = await render(<ExpensesScreen navigation={navigation as any} route={{} as any} />)
    const all = texts(r)
    expect(all.indexOf('Newer')).toBeLessThan(all.indexOf('Older'))
    expect(hasText(r, format(new Date(), 'EEE d MMM'))).toBe(true)
  })

  it('shows this month so far from the loaded expenses, with the GST you can claim', async () => {
    const lastMonth = format(subDays(new Date(new Date().getFullYear(), new Date().getMonth(), 1), 1), 'yyyy-MM-dd')
    serve([
      expense({ id: 'a', spentOn: format(new Date(), 'yyyy-MM-01'), amountCents: 12850, gstCents: 1168 }),
      expense({ id: 'b', spentOn: format(new Date(), 'yyyy-MM-01'), amountCents: 7500, gstCents: 682 }),
      expense({ id: 'c', spentOn: lastMonth, amountCents: 99900, gstCents: 9082 }),
    ])
    const r = await render(<ExpensesScreen navigation={navigation as any} route={{} as any} />)
    expect(hasText(r, `${format(new Date(), 'MMMM')} so far`)).toBe(true)
    expect(hasText(r, '$203.50')).toBe(true)
    expect(hasText(r, '$18.50 GST you can claim')).toBe(true)
    expect(hasText(r, '3 expenses')).toBe(true)
  })

  it('hides the month summary while another page is still to load', async () => {
    serve([expense({ spentOn: day(0) })], undefined, 'c1')
    const r = await render(<ExpensesScreen navigation={navigation as any} route={{} as any} />)
    expect(hasText(r, 'so far')).toBe(false)
    expect(hasText(r, 'Recent')).toBe(true)
  })

  it('gives the Tax report card a live financial-year subtitle', async () => {
    serve([expense()])
    const r = await render(<ExpensesScreen navigation={navigation as any} route={{} as any} />)
    expect(mockApi.get).toHaveBeenCalledWith('/earnings/tax-report?period=year')
    expect(hasText(r, 'FY 2025-26 · GST to pay $3,359.00')).toBe(true)
    await press(r, 'Tax report, FY 2025-26 · GST to pay $3,359.00')
    expect(navigation.navigate).toHaveBeenCalledWith('TaxReport')
  })

  it('says refund, not a negative amount, and falls back when there is no BAS', async () => {
    serve([expense()], { from: '2025-07-01', empty: false, bas: { basGstToPayCents: -8910 } })
    const refund = await render(<ExpensesScreen navigation={navigation as any} route={{} as any} />)
    expect(hasText(refund, 'FY 2025-26 · GST refund $89.10')).toBe(true)
    expect(hasText(refund, '-$')).toBe(false)

    serve([expense()], { from: '2025-07-01', empty: true, bas: null })
    const none = await render(<ExpensesScreen navigation={navigation as any} route={{} as any} />)
    expect(hasText(none, 'GST collected and GST on expenses')).toBe(true)
  })

  it('a manager makes no tax report request', async () => {
    mockRole = 'manager'
    serve([expense()])
    await render(<ExpensesScreen navigation={navigation as any} route={{} as any} />)
    expect(mockApi.get.mock.calls.some(([url]) => String(url).startsWith('/earnings/tax-report'))).toBe(false)
  })

  it('keeps Add expense inside the footer, clear of the GST note', async () => {
    serve([expense()])
    const r = await render(<ExpensesScreen navigation={navigation as any} route={{} as any} />)
    const footer = r.root.findByType(ScreenFooter)
    expect(footer.props.divider).toBe(true)
    expect(footer.findAllByType(Button).some((b) => b.props.label === 'Add expense')).toBe(true)
  })
})
