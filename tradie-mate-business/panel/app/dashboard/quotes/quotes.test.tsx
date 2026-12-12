import { afterEach, describe, expect, it, vi } from 'vitest'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import QuotesPage from './page'

vi.mock('../../panel-session', () => ({
  usePanelSession: () => ({ accountId: 'a', profileId: 'p', orgId: 'o', role: 'owner', expiresAt: '2026-12-04T00:00:00Z' }),
}))

const uuid = (n: string) => `${n.repeat(8)}-${n.repeat(4)}-4${n.repeat(3)}-8${n.repeat(3)}-${n.repeat(12)}`
const summary = {
  winRate: 0.6, waitingCents: 932000, averageReplyHours: 4, exclusions: [],
  nudgeEligibleCount: 3, periodFrom: '2026-12-01', periodTo: '2026-12-05', waitingCount: 4,
  averageWonCents: 185000,
  previous: { winRate: 0.52, averageReplyHours: 6, averageWonCents: 170000 },
  won: {
    count: 2, totalCents: 370000,
    items: [
      { quoteId: uuid('9'), customerName: 'Mark L.', jobTitle: 'Cooktop install', totalCents: 210000 },
      { quoteId: uuid('a'), customerName: 'Jen W.', jobTitle: null, totalCents: 160000 },
    ],
  },
}
const quote = {
  id: uuid('5'), customerName: 'Tom R.', state: 'opened', totalCents: 160000, openedCount: 2,
  sentAt: '2026-11-20T00:00:00Z', lastOpenedAt: '2026-11-21T00:00:00Z',
  customerId: uuid('b'), jobTitle: 'Bathroom reno', suburb: 'Bardon',
}

function mockFetch(handler: (url: string) => { body?: unknown; status?: number }) {
  const fn = vi.fn(async (url: string, init?: RequestInit) => {
    void init
    const r = handler(url)
    const status = r.status ?? 200
    return { ok: status < 400, status, json: async () => r.body ?? {} }
  })
  vi.stubGlobal('fetch', fn)
  return fn
}
const ok = (body: unknown) => ({ body })
function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(<QueryClientProvider client={qc}><QuotesPage /></QueryClientProvider>)
}
afterEach(() => vi.unstubAllGlobals())

describe('Quotes', () => {
  it('filled: metrics with notes, job line, view customer link, won this month', async () => {
    mockFetch((url) => {
      if (url.includes('/quotes/summary')) return ok(summary)
      if (url.includes('/quotes')) return ok({ items: [quote], nextCursor: null })
      return ok({})
    })
    renderPage()
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Tom R.' })).toBeTruthy())
    // Job title + suburb line (ADR-0042 B1).
    expect(screen.getByText('Bathroom reno · Bardon')).toBeTruthy()
    // View customer link to the customer id (ADR-0042 B1).
    const link = screen.getByRole('link', { name: /View customer Tom R\./ })
    expect(link.getAttribute('href')).toContain(`/dashboard/customers?customer=${uuid('b')}`)
    // Comparison note on win rate (ADR-0042 B4). 60% vs 52% = up 15%.
    expect(screen.getByText('Up 15% on last month')).toBeTruthy()
    // Won this month (ADR-0042 B5).
    expect(screen.getByText('Won this month')).toBeTruthy()
    expect(screen.getByText('Cooktop install')).toBeTruthy()
  })

  it('nudge confirm uses the eligible count and sends a key', async () => {
    const fn = mockFetch((url) => {
      if (url.includes('/quotes/summary')) return ok(summary)
      if (url.includes('/quotes/nudge')) return ok({ nudged: 3 })
      if (url.includes('/quotes')) return ok({ items: [quote], nextCursor: null })
      return ok({})
    })
    renderPage()
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Tom R.' })).toBeTruthy())
    fireEvent.click(screen.getByRole('button', { name: 'Nudge open quotes' }))
    const dialog = screen.getByRole('dialog')
    // Confirm names the exact eligible count (ADR-0042 D6).
    expect(within(dialog).getByText(/3 customers/)).toBeTruthy()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Send nudges' }))
    await waitFor(() => {
      const call = fn.mock.calls.find(([u]) => String(u).includes('/quotes/nudge'))
      expect(call).toBeTruthy()
      expect(new Headers((call![1] as RequestInit).headers).get('Idempotency-Key')).toMatch(/[0-9a-f-]{36}/)
    })
  })

  it('empty lists, no Fast replies / Why you lost (stay removed)', async () => {
    mockFetch((url) => (url.includes('/quotes/summary') ? ok({ winRate: null, waitingCents: 0, averageReplyHours: null, exclusions: [] }) : ok({ items: [], nextCursor: null })))
    renderPage()
    await waitFor(() => expect(screen.getByText('Nothing waiting to be opened.')).toBeTruthy())
    expect(screen.queryByText(/Fast replies/i)).toBeNull()
    expect(screen.queryByText(/Why you lost/i)).toBeNull()
  })

  it('error with retry', async () => {
    mockFetch(() => ({ status: 500, body: { error: 'Boom', code: 'INTERNAL' } }))
    renderPage()
    await waitFor(() => expect(screen.getAllByRole('alert').some((a) => a.textContent?.includes('Boom'))).toBe(true))
  })
})
