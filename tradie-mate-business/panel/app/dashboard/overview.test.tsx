import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import OverviewPage from './page'

let role: 'owner' | 'manager' = 'owner'
vi.mock('../panel-session', () => ({
  usePanelSession: () => ({ accountId: 'a', profileId: 'p', orgId: 'o', role, expiresAt: '2026-12-04T00:00:00Z' }),
}))

const uuid = (n: string) => `${n.repeat(8)}-${n.repeat(4)}-4${n.repeat(3)}-8${n.repeat(3)}-${n.repeat(12)}`
const money = {
  owedCents: 342000, overdueCents: 86000, paidThisMonthCents: 1248000, gstCents: 113455,
  nextPayoutCents: null, nextPayoutAt: null, keepForBasCents: 99600,
  expectedNext30Cents: 540000, expectedNext30Count: 6, afterBasCents: 1148400,
  paidPreviousMonthToDateCents: 1095000, owedCount: 7, overdueCount: 2,
}
const core = {
  money,
  today: [{ jobId: uuid('1'), title: 'Hot water', suburb: 'Paddington', scheduledAt: '2026-12-03T07:30:00Z', status: 'COMPLETED', profileId: uuid('2'), profileName: 'Dave' }],
  needsAttention: [{ kind: 'invoice_overdue', id: uuid('3'), label: 'Invoice INV-1 is overdue', detail: 'Hamilton Cafe · $640 owing' }],
  recentPayments: [{ invoiceId: uuid('4'), amountCents: 28600, paidAt: '2026-12-03T00:00:00Z', customerName: 'Sarah K.', invoiceNumber: 'INV 1042', method: 'card' }],
}
const native = { enquiriesNew: 1, enquiriesTotal: 9, viewsLast7Days: 40, sitesLive: 1, viewsThisMonth: 320, requestsThisMonth: 12, lastPublishedAt: '2026-12-02T00:00:00Z' }
const overview = { core, native }

function mockFetch(handler: (url: string) => { body?: unknown; status?: number }) {
  const fn = vi.fn(async (url: string) => {
    const r = handler(url)
    const status = r.status ?? 200
    return { ok: status < 400, status, json: async () => r.body ?? {} }
  })
  vi.stubGlobal('fetch', fn)
  return fn
}
function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(<QueryClientProvider client={qc}><OverviewPage /></QueryClientProvider>)
}
beforeEach(() => { role = 'owner' })
afterEach(() => vi.unstubAllGlobals())

describe('Overview', () => {
  it('filled: tiles, comparison note, forecast, task detail, payment meta, website group', async () => {
    mockFetch(() => ({ body: overview }))
    renderPage()
    await waitFor(() => expect(screen.getByText('Paid this month')).toBeTruthy())
    // Period comparison worded, not an arrow (ADR-0042 B4, §3.1). 1248000 vs 1095000 = +14%.
    expect(screen.getByText('Up 14% on last month')).toBeTruthy()
    // Forecast, money in only (ADR-0042 B2, decision 5).
    expect(screen.getByText('Expected next 30 days')).toBeTruthy()
    expect(screen.getByText('6 invoices due')).toBeTruthy()
    // Task detail second line (ADR-0042 B1).
    expect(screen.getByText('Hamilton Cafe · $640 owing')).toBeTruthy()
    // Payment meta: invoice number + method (ADR-0042 B1).
    expect(screen.getByText(/INV 1042 · Card/)).toBeTruthy()
    // Website group (ADR-0042 B3).
    expect(screen.getByText('Your website')).toBeTruthy()
    expect(screen.getByText('Visits this month')).toBeTruthy()
  })

  it('empty: no jobs, no tasks, no payments', async () => {
    mockFetch(() => ({ body: { core: { money, today: [], needsAttention: [], recentPayments: [] }, native } }))
    renderPage()
    await waitFor(() => expect(screen.getByText('No jobs today.')).toBeTruthy())
    expect(screen.getByText('Nothing needs you right now.')).toBeTruthy()
    expect(screen.getByText('No recent payments.')).toBeTruthy()
  })

  it('error with retry', async () => {
    mockFetch(() => ({ status: 500, body: { error: 'Boom', code: 'INTERNAL' } }))
    renderPage()
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('Boom'))
  })

  it('manager: money is null, no money tiles, no recent payments, website group still shows', async () => {
    role = 'manager'
    mockFetch(() => ({ body: { core: { ...core, money: null, recentPayments: [] }, native } }))
    renderPage()
    await waitFor(() => expect(screen.getByText('Hot water')).toBeTruthy())
    expect(screen.queryByText('Paid this month')).toBeNull()
    expect(screen.queryByText('Recent payments')).toBeNull()
    expect(screen.getByText('Your website')).toBeTruthy()
  })
})
