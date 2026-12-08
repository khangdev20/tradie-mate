import { afterEach, describe, expect, it, vi } from 'vitest'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import type { ReactElement } from 'react'
import OverviewPage from './page'
import ReportsPage from './reports/page'
import QuotesPage from './quotes/page'
import PaymentsPage from './payments/page'
import TemplatesPage from './templates/page'
import SiteIntroPage from './intro/page'
import { ReviewBoard } from './reviews/ReviewBoard'
import { ScheduleBoard } from './schedule/ScheduleBoard'
import { CustomerDirectory } from './customers/CustomerDirectory'
import { DashboardShell } from './DashboardShell'

/** ADR-0042 step B0: Panel-side defects. Mocks use the shapes the Business API really sends. */
const session = vi.hoisted(() => ({
  current: { accountId: 'a', profileId: 'p', orgId: 'o', role: 'owner' as 'owner' | 'manager', expiresAt: '2026-12-04T00:00:00Z', orgName: 'Kai Electrical' as string | null },
}))
vi.mock('../panel-session', () => ({
  usePanelSession: () => session.current,
  usePanelSessionActions: () => ({ signOut: async () => {}, signingOut: false, notice: '' }),
}))
vi.mock('next/navigation', () => ({ usePathname: () => '/dashboard', useRouter: () => ({ push: () => {} }), useSearchParams: () => new URLSearchParams() }))

const uuid = (n: string) => `${n.repeat(8)}-${n.repeat(4)}-4${n.repeat(3)}-8${n.repeat(3)}-${n.repeat(12)}`
const money = { owedCents: 342000, overdueCents: 86000, paidThisMonthCents: 1248000, gstCents: 113455, nextPayoutCents: null, nextPayoutAt: null, keepForBasCents: 99600 }
const overviewResponse = {
  core: {
    money,
    today: [{ jobId: uuid('1'), title: 'Hot water', suburb: 'Paddington', scheduledAt: '2026-12-03T07:30:00Z', status: 'COMPLETED', profileId: uuid('2'), profileName: 'Dave' }],
    needsAttention: [
      { kind: 'invoice_overdue', id: uuid('3'), label: 'Invoice INV-1 is overdue' },
      { kind: 'review_reply', id: uuid('4'), label: 'A review needs a reply' },
      { kind: 'quote_stale', id: uuid('5'), label: 'A quote has had no answer' },
    ],
    recentPayments: [{ invoiceId: uuid('4'), amountCents: 28600, paidAt: '2026-12-03T00:00:00Z', customerName: 'Sarah K.' }],
  },
  native: { enquiriesNew: 1, enquiriesTotal: 2, viewsLast7Days: 12, sitesLive: 1 },
}
const reports = { period: 'quarter', revenueCents: 3505000, jobsCount: 118, averageJobCents: 29500, repeatRate: 0.41, weeklyRevenueCents: [182000], basGstCollectedCents: 318636, basGstOnExpensesCents: 41200, exclusions: [] }
const quotesSummary = { winRate: 0.6, waitingCents: 932000, averageReplyHours: 4, exclusions: [], nudgeEligibleCount: 3 }
const quote = (id: string, name: string) => ({ id, customerName: name, state: 'opened', totalCents: 160000, openedCount: 2, sentAt: '2026-11-20T00:00:00Z', lastOpenedAt: null })
const review = (id: string, name: string) => ({ id, rating: 5, body: `Review from ${name}`, customerName: name, reply: null, createdAt: '2026-12-01T00:00:00Z', profileId: null })
const customer = (id: string, name: string, source = 'MANUAL') => ({ id, name, phone: '0431220118', suburb: 'Paddington', source, jobsCount: 1, spentCents: 124000, lastJobAt: null })
const invoice = (id: string, number: string) => ({ id, number, status: 'SENT', totalCents: 64000, gstCents: 5818, customerName: 'Hamilton Cafe', dueAt: '2026-12-20T00:00:00Z', paidAt: null })
const schedule = {
  from: '2026-12-03', to: '2026-12-04',
  days: [
    { day: '2026-12-03', people: [{ profileId: uuid('2'), name: 'Dave', jobs: [] }] },
    { day: '2026-12-04', people: [] },
  ],
  unassigned: [{ jobId: uuid('8'), title: 'Outdoor tap', suburb: 'Red Hill', scheduledAt: null, status: 'PENDING' }],
}

type Handler = (url: string, init?: RequestInit) => { body?: unknown; status?: number }
function mockFetch(handler: Handler) {
  const fn = vi.fn(async (url: string, init?: RequestInit) => {
    const r = handler(url, init)
    const status = r.status ?? 200
    return { ok: status < 400, status, json: async () => r.body ?? {} }
  })
  vi.stubGlobal('fetch', fn)
  return fn
}
const ok = (body: unknown) => ({ body })
function renderPage(node: ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(<QueryClientProvider client={qc}>{node}</QueryClientProvider>)
}
const callsTo = (fn: ReturnType<typeof mockFetch>, part: string, method = 'GET') =>
  fn.mock.calls.filter(([u, i]) => String(u).includes(part) && ((i as RequestInit | undefined)?.method ?? 'GET') === method)
const header = (call: unknown[], name: string) => new Headers((call[1] as RequestInit).headers).get(name)

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
  session.current = { ...session.current, role: 'owner', orgName: 'Kai Electrical' }
})

describe('D1: Overview parses the { core, native } response', () => {
  it('shows the figures instead of an error', async () => {
    mockFetch(() => ok(overviewResponse))
    renderPage(<OverviewPage />)
    await waitFor(() => expect(screen.getByText('Paid this month')).toBeTruthy())
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.getByText('Hot water')).toBeTruthy()
  })
})

describe('D3: Needs-you tasks map the kinds Core sends', () => {
  it('links each task to its screen with a specific action', async () => {
    mockFetch(() => ok(overviewResponse))
    renderPage(<OverviewPage />)
    const remind = await screen.findByRole('link', { name: 'Remind: Invoice INV-1 is overdue' })
    expect(remind.getAttribute('href')).toBe('/dashboard/payments')
    expect(screen.getByRole('link', { name: 'Reply: A review needs a reply' }).getAttribute('href')).toBe('/dashboard/reviews')
    expect(screen.getByRole('link', { name: 'Nudge: A quote has had no answer' }).getAttribute('href')).toBe('/dashboard/quotes')
    expect(screen.queryByRole('link', { name: /^Open:/ })).toBeNull()
  })
})

describe('D11: managers see no money on Overview and Customers', () => {
  it('Overview hides the money tiles and payments when money is null', async () => {
    session.current = { ...session.current, role: 'manager' }
    mockFetch(() => ok({ ...overviewResponse, core: { ...overviewResponse.core, money: null, recentPayments: [], needsAttention: [] } }))
    renderPage(<OverviewPage />)
    await waitFor(() => expect(screen.getByText('Hot water')).toBeTruthy())
    expect(screen.queryByText('Paid this month')).toBeNull()
    expect(screen.queryByText('Keep for BAS')).toBeNull()
    expect(screen.queryByRole('region', { name: 'Recent payments' })).toBeNull()
  })

  it('Customers drops the Spent column for managers', async () => {
    session.current = { ...session.current, role: 'manager' }
    mockFetch((url) => url.includes('/v1/customers/')
      ? ok({ ...customer(uuid('a'), 'Sarah'), spentCents: null, notes: null })
      : ok({ items: [{ ...customer(uuid('a'), 'Sarah'), spentCents: null }], nextCursor: null }))
    renderPage(<CustomerDirectory />)
    await waitFor(() => expect(screen.getAllByText('Sarah').length).toBeGreaterThan(0))
    expect(screen.queryByRole('columnheader', { name: 'Spent' })).toBeNull()
  })
})

describe('D5: Reports labels do not claim GST is included', () => {
  it('weekly revenue is marked ex GST and nothing says GST included', async () => {
    mockFetch(() => ok(reports))
    renderPage(<ReportsPage />)
    await waitFor(() => expect(screen.getByText('Revenue each week')).toBeTruthy())
    expect(screen.queryByText(/GST included/)).toBeNull()
    // The weekly chart stays ex GST (ADR-0042 D5).
    expect(screen.getByText('Ex GST')).toBeTruthy()
  })
})

describe('D6 / D6b: Quotes nudge count and reply label', () => {
  it('the confirm names the number Core will text, and the metric is the customer answer time', async () => {
    mockFetch((url) => {
      if (url.includes('/quotes/summary')) return ok(quotesSummary)
      if (url.includes('/quotes')) return ok({ items: [quote(uuid('5'), 'Tom R.')], nextCursor: null })
      return ok({})
    })
    renderPage(<QuotesPage />)
    await waitFor(() => expect(screen.getByText('Tom R.')).toBeTruthy())
    expect(screen.getByText('Customers answer in')).toBeTruthy()
    expect(screen.queryByText('Average reply')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Nudge open quotes' }))
    expect(within(screen.getByRole('dialog')).getByText(/3 customers/)).toBeTruthy()
  })

  it('the nudge button is off when Core says no one is eligible', async () => {
    mockFetch((url) => {
      if (url.includes('/quotes/summary')) return ok({ ...quotesSummary, nudgeEligibleCount: 0 })
      if (url.includes('/quotes')) return ok({ items: [quote(uuid('5'), 'Tom R.')], nextCursor: null })
      return ok({})
    })
    renderPage(<QuotesPage />)
    await waitFor(() => expect(screen.getByText('Tom R.')).toBeTruthy())
    expect((screen.getByRole('button', { name: 'Nudge open quotes' }) as HTMLButtonElement).disabled).toBe(true)
  })
})

describe('D7: customer source labels and the website filter', () => {
  it('shows readable sources and filters on the WEBSITE enum', async () => {
    mockFetch((url) => url.includes('/v1/customers/')
      ? ok({ ...customer(uuid('a'), 'Web Wendy', 'WEBSITE'), notes: null })
      : ok({ items: [customer(uuid('a'), 'Web Wendy', 'WEBSITE'), customer(uuid('b'), 'Phone Phil', 'PHONE_CALL')], nextCursor: null }))
    renderPage(<CustomerDirectory />)
    await waitFor(() => expect(screen.getAllByText('Web Wendy').length).toBeGreaterThan(0))
    expect(screen.queryByText('WEBSITE')).toBeNull()
    expect(screen.queryByText('PHONE_CALL')).toBeNull()
    expect(screen.getAllByText('Phone call').length).toBeGreaterThan(0)
    fireEvent.click(screen.getByRole('radio', { name: /From website/ }))
    expect(within(screen.getByRole('table', { name: 'Customers' })).queryByText('Phone Phil')).toBeNull()
    expect(within(screen.getByRole('table', { name: 'Customers' })).getByText('Web Wendy')).toBeTruthy()
  })
})

describe('D8: one Idempotency-Key per intent on every write', () => {
  it('note saves send a key, and a new note gets a new key', async () => {
    const fn = mockFetch((url) => {
      if (url.includes('/notes')) return ok({ ok: true })
      if (url.includes('/v1/customers/')) return ok({ ...customer(uuid('a'), 'Sarah'), notes: 'Old' })
      return ok({ items: [customer(uuid('a'), 'Sarah')], nextCursor: null })
    })
    renderPage(<CustomerDirectory />)
    for (const note of ['A', 'B']) {
      fireEvent.click(await screen.findByRole('button', { name: /Edit note|Add note/ }))
      fireEvent.change(screen.getByLabelText('Note for Sarah'), { target: { value: note } })
      fireEvent.click(screen.getByRole('button', { name: 'Save note' }))
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    }
    const keys = callsTo(fn, '/notes', 'PUT').map((c) => header(c, 'Idempotency-Key'))
    expect(keys).toHaveLength(2)
    expect(keys[0]).toMatch(/^[0-9a-f-]{36}$/)
    expect(keys[1]).not.toBe(keys[0])
  })
})

describe('D2 / D8 / D10: Schedule', () => {
  it('builds the week from today in the business timezone', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-04T22:30:00Z')) // 08:30 on Sat 5 Dec in Brisbane
    const fn = mockFetch(() => ok(schedule))
    renderPage(<ScheduleBoard />)
    await waitFor(() => expect(callsTo(fn, '/v1/schedule').length).toBeGreaterThan(0))
    expect(String(callsTo(fn, '/v1/schedule')[0]![0])).toContain('from=2026-12-05&to=2026-12-11')
  })

  it('assigning by clicking a cell sends that column day and a key', async () => {
    const fn = mockFetch((url) => (url.includes('/assignment') ? ok({ ok: true }) : ok(schedule)))
    renderPage(<ScheduleBoard />)
    fireEvent.click(await screen.findByText('Outdoor tap, Red Hill'))
    fireEvent.click(screen.getByRole('gridcell', { name: 'Dave, Thu, 3 Dec' }))
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Assign' }))
    await waitFor(() => expect(callsTo(fn, '/assignment', 'PUT')).toHaveLength(1))
    const call = callsTo(fn, '/assignment', 'PUT')[0]!
    expect(JSON.parse(String((call[1] as RequestInit).body))).toEqual({ profileId: uuid('2'), day: '2026-12-03' })
    expect(header(call, 'Idempotency-Key')).toMatch(/^[0-9a-f-]{36}$/)
  })

  it('the keyboard path asks for the day as well as the person', async () => {
    const fn = mockFetch((url) => (url.includes('/assignment') ? ok({ ok: true }) : ok(schedule)))
    renderPage(<ScheduleBoard />)
    fireEvent.click(await screen.findByText('Outdoor tap, Red Hill'))
    fireEvent.change(screen.getByLabelText('Day'), { target: { value: '2026-12-04' } })
    fireEvent.click(screen.getByRole('button', { name: 'Dave' }))
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByText(/Fri, 4 Dec/)).toBeTruthy()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Assign' }))
    await waitFor(() => expect(callsTo(fn, '/assignment', 'PUT')).toHaveLength(1))
    expect(JSON.parse(String((callsTo(fn, '/assignment', 'PUT')[0]![1] as RequestInit).body)).day).toBe('2026-12-04')
  })
})

describe('D12: no invented workspace data', () => {
  it('the shell shows the org name from /v1/me and no fixed badges', async () => {
    mockFetch(() => ok({}))
    renderPage(<DashboardShell><p>Body</p></DashboardShell>)
    expect(screen.getAllByText('Kai Electrical').length).toBeGreaterThan(0)
    expect(screen.queryByText(/Dave's Plumbing/)).toBeNull()
    expect(screen.queryByText(/3 people/)).toBeNull()
    const nav = screen.getByRole('navigation', { name: 'Control panel' })
    expect(within(nav).queryByText(/new$/)).toBeNull()
    expect(within(nav).queryByText('needs attention')).toBeNull()
  })

  it('template picker and website intro are labelled sample data', () => {
    renderPage(<TemplatesPage />)
    expect(screen.getByText('Sample data')).toBeTruthy()
  })

  it('website intro is labelled sample data', () => {
    renderPage(<SiteIntroPage />)
    expect(screen.getByText('Sample data')).toBeTruthy()
  })
})

describe('D14: Load more reaches rows past the first page', () => {
  const cases: Array<{ name: string; page: () => ReactElement; list: string; summary?: [string, unknown]; first: unknown; second: unknown; firstText: string; secondText: string }> = [
    { name: 'customers', page: () => <CustomerDirectory />, list: '/v1/customers',
      first: customer(uuid('a'), 'First Fran'), second: customer(uuid('b'), 'Second Sam'), firstText: 'First Fran', secondText: 'Second Sam' },
    { name: 'invoices', page: () => <PaymentsPage />, list: '/v1/payments/invoices', summary: ['/payments/summary', money],
      first: invoice(uuid('a'), 'INV 1'), second: invoice(uuid('b'), 'INV 2'), firstText: 'INV 1', secondText: 'INV 2' },
    { name: 'quotes', page: () => <QuotesPage />, list: '/v1/quotes', summary: ['/quotes/summary', quotesSummary],
      first: quote(uuid('a'), 'First Fran'), second: quote(uuid('b'), 'Second Sam'), firstText: 'First Fran', secondText: 'Second Sam' },
    { name: 'reviews', page: () => <ReviewBoard />, list: '/v1/reviews', summary: ['/reviews/summary', { averageRating: 5, count: 2, needsReplyCount: 2 }],
      first: review(uuid('a'), 'First Fran'), second: review(uuid('b'), 'Second Sam'), firstText: 'Review from First Fran', secondText: 'Review from Second Sam' },
  ]

  for (const c of cases) {
    it(`${c.name}: fetches the next cursor and appends`, async () => {
      const fn = mockFetch((url) => {
        if (c.summary && url.includes(c.summary[0])) return ok(c.summary[1])
        if (url.includes(c.list) && url.includes(`cursor=${uuid('a')}`)) return ok({ items: [c.second], nextCursor: null })
        if (url.includes(`${c.list}/`)) return ok({ ...(c.first as object), notes: null })
        if (url.includes(c.list)) return ok({ items: [c.first], nextCursor: uuid('a') })
        return ok({})
      })
      renderPage(c.page())
      await waitFor(() => expect(screen.getAllByText(c.firstText).length).toBeGreaterThan(0))
      expect(screen.queryByText(c.secondText)).toBeNull()
      const more = screen.getByRole('button', { name: /Load more/ })
      fireEvent.click(more)
      await waitFor(() => expect(screen.getAllByText(c.secondText).length).toBeGreaterThan(0))
      expect(fn.mock.calls.some(([u]) => String(u).includes(`cursor=${uuid('a')}`))).toBe(true)
      expect(screen.getAllByText(c.firstText).length).toBeGreaterThan(0)
      expect(screen.queryByRole('button', { name: /Load more/ })).toBeNull()
      expect(screen.getByText(/Showing 2 /).closest('[role="status"]')).toBeTruthy()
    })
  }
})
