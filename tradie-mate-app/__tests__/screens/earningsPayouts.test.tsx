import React from 'react'
import ReactTestRenderer, { act } from 'react-test-renderer'
import { ThemeProvider } from '@tradiemate/ui-native'
import api from '../../src/services/apiService'
import { EarningsScreen } from '../../src/screens/earnings/EarningsScreen'

type Renderer = ReactTestRenderer.ReactTestRenderer

jest.mock('../../src/services/apiService', () => ({
  __esModule: true,
  default: { get: jest.fn(), post: jest.fn(), patch: jest.fn(), delete: jest.fn() },
}))

let mockRole: 'owner' | 'manager' | 'tradie' = 'owner'
jest.mock('../../src/store/auth.store', () => ({
  useAuthStore: (select: (s: unknown) => unknown) =>
    select({ profileContext: { activeProfile: { id: 'p1', orgId: 'o1', orgName: 'Dave Plumbing', role: mockRole } } }),
}))

const mockApi = api as unknown as { get: jest.Mock; post: jest.Mock }
const body = (data: unknown) => Promise.resolve({ success: true, data })

const navigation = { navigate: jest.fn(), goBack: jest.fn() }
const live: Renderer[] = []

const STATS = {
  period: 'month',
  totalEarned: 150000,
  jobsCount: 3,
  avgJobValue: 50000,
  pendingPayout: 25000,
  chartData: [{ label: '1', amount: 150000 }],
}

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

function serve(payoutsHandler: () => Promise<unknown>) {
  mockApi.get.mockImplementation((url: string) => {
    if (url.startsWith('/earnings/stats')) return body(STATS)
    if (url === '/earnings/payouts') return payoutsHandler()
    return body({})
  })
}

beforeEach(() => {
  jest.clearAllMocks()
  mockRole = 'owner'
})

afterEach(async () => {
  await act(async () => {
    live.forEach((r) => r.unmount())
  })
  live.length = 0
})

describe('Earnings: Payout history', () => {
  it('renders payout rows from the API with amount, status label and dates', async () => {
    serve(() =>
      body({
        payouts: [
          {
            id: 'po-1',
            amountCents: 125000,
            currency: 'AUD',
            status: 'paid',
            createdAt: '2026-12-01T01:00:00.000Z',
            expectedArrivalAt: '2026-12-03T01:00:00.000Z',
            paidAt: '2026-12-02T01:00:00.000Z',
          },
          {
            id: 'po-2',
            amountCents: 45000,
            currency: 'AUD',
            status: 'pending',
            createdAt: '2026-12-08T01:00:00.000Z',
            expectedArrivalAt: '2026-12-10T01:00:00.000Z',
            paidAt: null,
          },
          {
            id: 'po-3',
            amountCents: 30000,
            currency: 'AUD',
            status: 'processing',
            createdAt: '2026-12-09T01:00:00.000Z',
            expectedArrivalAt: null,
            paidAt: null,
          },
        ],
      }),
    )

    const r = await render(<EarningsScreen navigation={navigation} />)
    expect(mockApi.get).toHaveBeenCalledWith('/earnings/payouts')
    expect(hasText(r, 'Payouts')).toBe(true)
    expect(hasText(r, '$1,250.00')).toBe(true)
    expect(hasText(r, 'Paid')).toBe(true)
    expect(hasText(r, 'Paid 2 Dec 2026')).toBe(true)
    expect(hasText(r, '$450.00')).toBe(true)
    expect(hasText(r, 'Pending')).toBe(true)
    expect(hasText(r, 'Arrives 10 Dec 2026')).toBe(true)
    expect(hasText(r, '$300.00')).toBe(true)
    expect(hasText(r, 'Processing')).toBe(true)
  })

  it('shows failed status as text, not colour only', async () => {
    serve(() =>
      body({
        payouts: [
          {
            id: 'po-fail',
            amountCents: 8250,
            currency: 'AUD',
            status: 'failed',
            createdAt: '2026-12-05T01:00:00.000Z',
            expectedArrivalAt: null,
            paidAt: null,
          },
        ],
      }),
    )

    const r = await render(<EarningsScreen navigation={navigation} />)
    expect(hasText(r, '$82.50')).toBe(true)
    expect(hasText(r, 'Failed')).toBe(true)
  })

  it('shows an empty state when there are no payouts', async () => {
    serve(() => body({ payouts: [] }))
    const r = await render(<EarningsScreen navigation={navigation} />)
    expect(hasText(r, 'Payouts')).toBe(true)
    expect(hasText(r, 'No payouts yet')).toBe(true)
  })

  it.each(['manager', 'tradie'] as const)('hides payouts and makes no call for a %s', async (role) => {
    mockRole = role
    serve(() => body({ payouts: [] }))
    const r = await render(<EarningsScreen navigation={navigation} />)
    expect(mockApi.get).not.toHaveBeenCalledWith('/earnings/payouts')
    expect(hasText(r, 'Payouts')).toBe(false)
    expect(hasText(r, '$1,500.00')).toBe(true)
  })

  it('shows plain text if the API returns 403', async () => {
    serve(() => Promise.reject(Object.assign(new Error('Only the owner can view payouts.'), { status: 403 })))
    const r = await render(<EarningsScreen navigation={navigation} />)
    expect(hasText(r, 'Only the business owner can view payouts.')).toBe(true)
    expect(hasText(r, '$1,500.00')).toBe(true)
  })

  it('shows an inline error with retry without blocking earnings stats', async () => {
    let calls = 0
    serve(() => {
      calls += 1
      if (calls === 1) return Promise.reject(new Error('Network down'))
      return body({
        payouts: [
          {
            id: 'po-retry',
            amountCents: 9900,
            currency: 'AUD',
            status: 'paid',
            createdAt: '2026-12-07T01:00:00.000Z',
            expectedArrivalAt: null,
            paidAt: '2026-12-08T01:00:00.000Z',
          },
        ],
      })
    })

    const r = await render(<EarningsScreen navigation={navigation} />)
    expect(hasText(r, '$1,500.00')).toBe(true)
    expect(hasText(r, 'Couldn’t load payouts')).toBe(true)

    const retry = r.root.find(
      (n) => typeof n.type !== 'string' && n.props.accessibilityLabel === 'Try again loading payouts' && typeof n.props.onPress === 'function',
    )
    await act(async () => {
      await retry.props.onPress()
    })

    expect(hasText(r, '$99.00')).toBe(true)
    expect(hasText(r, 'Paid 8 Dec 2026')).toBe(true)
  })

  it('renders ui-native hero, stat strip and payouts cleanly in dark mode', async () => {
    serve(() => body({ payouts: [] }))
    let r: Renderer
    await act(async () => {
      r = ReactTestRenderer.create(
        <ThemeProvider scheme="dark">
          <EarningsScreen navigation={navigation} />
        </ThemeProvider>,
      )
    })
    live.push(r!)
    expect(hasText(r!, 'Earned this month, incl. GST')).toBe(true)
    expect(hasText(r!, '$1,500.00')).toBe(true)
    expect(hasText(r!, 'Avg job')).toBe(true)
    expect(hasText(r!, 'No payouts yet')).toBe(true)
  })
})
