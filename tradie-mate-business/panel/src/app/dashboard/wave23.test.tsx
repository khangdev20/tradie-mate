import { afterEach, describe, expect, it, vi } from 'vitest'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import OverviewPage from './page'
import ReportsPage from './reports/page'
import QuotesPage from './quotes/page'
import { ReviewBoard } from './reviews/ReviewBoard'
import { ScheduleBoard } from './schedule/ScheduleBoard'

vi.mock('../panel-session', () => ({
  usePanelSession: () => ({ accountId: 'a', profileId: 'p', orgId: 'o', role: 'owner', expiresAt: '2026-12-04T00:00:00Z' }),
}))

const uuid = (n: string) => `${n.repeat(8)}-${n.repeat(4)}-4${n.repeat(3)}-8${n.repeat(3)}-${n.repeat(12)}`
// `/v1/overview` sends `{ core, native }` (ADR-0042 D1).
const overviewCore = {
  money: { owedCents: 342000, overdueCents: 86000, paidThisMonthCents: 1248000, gstCents: 113455, nextPayoutCents: null, nextPayoutAt: null, keepForBasCents: 99600 },
  today: [{ jobId: uuid('1'), title: 'Hot water', suburb: 'Paddington', scheduledAt: '2026-12-03T07:30:00Z', status: 'COMPLETED', profileId: uuid('2'), profileName: 'Dave' }],
  needsAttention: [{ kind: 'invoice_overdue', id: uuid('3'), label: 'Invoice INV-1 is overdue' }],
  recentPayments: [{ invoiceId: uuid('4'), amountCents: 28600, paidAt: '2026-12-03T00:00:00Z', customerName: 'Sarah K.' }],
}
const overview = { core: overviewCore, native: { enquiriesNew: 0, enquiriesTotal: 0, viewsLast7Days: 0, sitesLive: 0 } }
const reports = { period: 'quarter', revenueCents: 3505000, jobsCount: 118, averageJobCents: 29500, repeatRate: 0.41, weeklyRevenueCents: [182000, 214000], basGstCollectedCents: 318636, basGstOnExpensesCents: 41200, exclusions: [] }
const quotesSummary = { winRate: 0.6, waitingCents: 932000, averageReplyHours: 4, exclusions: [] }
const quote = { id: uuid('5'), customerName: 'Tom R.', state: 'opened', totalCents: 160000, openedCount: 2, sentAt: '2026-11-20T00:00:00Z', lastOpenedAt: '2026-11-21T00:00:00Z' }
const reviewsSummary = { averageRating: 4.8, count: 12, needsReplyCount: 2 }
const review = { id: uuid('6'), rating: 5, body: 'Great work.', customerName: 'Sarah K.', reply: null, createdAt: '2026-12-01T00:00:00Z', profileId: uuid('2') }
const schedule = {
  from: '2026-12-03', to: '2026-12-09',
  days: [{ day: '2026-12-03', people: [{ profileId: uuid('2'), name: 'Dave', jobs: [{ jobId: uuid('7'), title: 'Hot water', suburb: 'Paddington', status: 'CONFIRMED', scheduledAt: '2026-12-03T07:30:00Z' }] }] }],
  unassigned: [{ jobId: uuid('8'), title: 'Outdoor tap', suburb: 'Red Hill', scheduledAt: null, status: 'PENDING' }],
}

function mockFetch(handler: (url: string, init?: RequestInit) => { body?: unknown; status?: number }) {
  const fn = vi.fn(async (url: string, init?: RequestInit) => {
    const r = handler(url, init)
    const status = r.status ?? 200
    return { ok: status < 400, status, json: async () => r.body ?? {} }
  })
  vi.stubGlobal('fetch', fn)
  return fn
}
const ok = (body: unknown) => ({ body })
function renderPage(node: React.ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(<QueryClientProvider client={qc}>{node}</QueryClientProvider>)
}
afterEach(() => vi.unstubAllGlobals())

describe('Overview', () => {
  it('filled tiles + today + payments', async () => {
    mockFetch(() => ok(overview))
    renderPage(<OverviewPage />)
    await waitFor(() => expect(screen.getByText('Paid this month')).toBeTruthy())
    expect(screen.getByText('Hot water')).toBeTruthy()
    expect(screen.getByText('Sarah K.')).toBeTruthy()
  })
  it('error with retry', async () => {
    mockFetch(() => ({ status: 500, body: { error: 'Boom', code: 'INTERNAL' } }))
    renderPage(<OverviewPage />)
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('Boom'))
  })
})

describe('Reports', () => {
  it('metrics + weekly + BAS from API', async () => {
    mockFetch(() => ok(reports))
    renderPage(<ReportsPage />)
    await waitFor(() => expect(screen.getAllByText('$35,050.00').length).toBeGreaterThan(0))
    expect(screen.getByText('118')).toBeTruthy()
    expect(screen.getByText('GST collected')).toBeTruthy()
  })
  it('empty weekly renders without crash', async () => {
    mockFetch(() => ok({ ...reports, weeklyRevenueCents: [] }))
    renderPage(<ReportsPage />)
    await waitFor(() => expect(screen.getByText('Revenue each week')).toBeTruthy())
  })
})

describe('Quotes', () => {
  it('metrics + cards + nudge confirm with key', async () => {
    const fn = mockFetch((url) => {
      if (url.includes('/quotes/summary')) return ok(quotesSummary)
      if (url.includes('/quotes/nudge')) return ok({ ok: true, nudged: 1 })
      if (url.includes('/quotes')) return ok({ items: [quote], nextCursor: null })
      return ok({})
    })
    renderPage(<QuotesPage />)
    await waitFor(() => expect(screen.getByText('Tom R.')).toBeTruthy())
    fireEvent.click(screen.getByRole('button', { name: 'Nudge open quotes' }))
    const dialog = screen.getByRole('dialog')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Send nudges' }))
    await waitFor(() => {
      const call = fn.mock.calls.find(([u]) => String(u).includes('/quotes/nudge'))
      expect(call).toBeTruthy()
      expect(new Headers((call![1] as RequestInit).headers).get('Idempotency-Key')).toMatch(/[0-9a-f-]{36}/)
    })
  })
  it('empty lists', async () => {
    mockFetch((url) => (url.includes('/quotes/summary') ? ok(quotesSummary) : ok({ items: [], nextCursor: null })))
    renderPage(<QuotesPage />)
    await waitFor(() => expect(screen.getByText('Nothing waiting to be opened.')).toBeTruthy())
  })
})

describe('Reviews', () => {
  it('summary + reply confirm with key', async () => {
    const fn = mockFetch((url, init) => {
      if (url.includes('/reviews/summary')) return ok(reviewsSummary)
      if (url.includes('/reply')) return ok({ ok: true })
      if (url.includes('/reviews')) return ok({ items: [review], nextCursor: null })
      return ok({})
    })
    renderPage(<ReviewBoard />)
    await waitFor(() => expect(screen.getByText('Great work.')).toBeTruthy())
    fireEvent.click(screen.getByRole('button', { name: 'Reply to Sarah K.' }))
    const dialog = screen.getByRole('dialog')
    fireEvent.change(within(dialog).getByLabelText('Reply to Sarah K.'), { target: { value: 'Thanks!' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Post reply' }))
    await waitFor(() => {
      const call = fn.mock.calls.find(([u, i]) => String(u).includes('/reply') && (i as RequestInit)?.method === 'PUT')
      expect(call).toBeTruthy()
      expect(new Headers((call![1] as RequestInit).headers).get('Idempotency-Key')).toMatch(/[0-9a-f-]{36}/)
    })
  })
  it('empty', async () => {
    mockFetch((url) => (url.includes('/reviews/summary') ? ok(reviewsSummary) : ok({ items: [], nextCursor: null })))
    renderPage(<ReviewBoard />)
    await waitFor(() => expect(screen.getByText('No reviews here yet.')).toBeTruthy())
  })
})

describe('Schedule', () => {
  it('grid + unassigned + assign confirm', async () => {
    const fn = mockFetch((url) => {
      if (url.includes('/assignment')) return ok({ ok: true })
      if (url.includes('/schedule')) return ok(schedule)
      return ok({})
    })
    renderPage(<ScheduleBoard />)
    await waitFor(() => expect(screen.getByText('Outdoor tap, Red Hill')).toBeTruthy())
    fireEvent.click(screen.getByText('Outdoor tap, Red Hill'))
    fireEvent.click(screen.getByRole('button', { name: 'Dave' }))
    const dialog = screen.getByRole('dialog')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Assign' }))
    await waitFor(() => {
      const call = fn.mock.calls.find(([u, i]) => String(u).includes('/assignment') && (i as RequestInit)?.method === 'PUT')
      expect(call).toBeTruthy()
    })
  })
  it('conflict shows reason and does not move the card', async () => {
    mockFetch((url) => {
      if (url.includes('/assignment')) return { status: 409, body: { error: 'Conflict', code: 'DOCUMENT_BLOCK', details: { reason: 'Licence missing.' } } }
      if (url.includes('/schedule')) return ok(schedule)
      return ok({})
    })
    renderPage(<ScheduleBoard />)
    await waitFor(() => expect(screen.getByText('Outdoor tap, Red Hill')).toBeTruthy())
    fireEvent.click(screen.getByText('Outdoor tap, Red Hill'))
    fireEvent.click(screen.getByRole('button', { name: 'Dave' }))
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Assign' }))
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('Licence missing.'))
    expect(screen.getByText('Outdoor tap, Red Hill')).toBeTruthy()
  })
})