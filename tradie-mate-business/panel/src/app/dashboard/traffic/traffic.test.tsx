import { afterEach, describe, expect, it, vi } from 'vitest'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import { TrafficReport } from './TrafficReport'

vi.mock('../../panel-session', () => ({
  usePanelSession: () => ({ accountId: 'a', profileId: 'p', orgId: 'o', role: 'owner', expiresAt: '2026-12-04T00:00:00Z' }),
}))

const totals = { visits: 109, calls: 18, requests: 3, bookings: 1, paidOnlineCents: 42000, bySource: { google: 63, direct: 24, facebook: 22 } }
const traffic = {
  range: '30d', current: totals, previous: null,
  series: [
    { date: '2026-11-06', visits: 11 },
    { date: '2026-11-07', visits: 9 },
    { date: '2026-11-08', visits: 18 },
  ],
}

function mockFetch(handler: (url: string) => { body?: unknown; status?: number }) {
  const fn = vi.fn(async (url: string) => {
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
  return render(<QueryClientProvider client={qc}><TrafficReport /></QueryClientProvider>)
}
afterEach(() => vi.unstubAllGlobals())

describe('Traffic', () => {
  it('filled: daily series chart with a text-alternative table, sources, no Paid online', async () => {
    mockFetch(() => ok(traffic))
    renderPage()
    await waitFor(() => expect(screen.getAllByText('109').length).toBeGreaterThan(0))
    // Text alternative to the chart (ADR-0042 §3.1).
    const table = screen.getByRole('table')
    expect(table.querySelector('caption')?.textContent).toBe('Visits per day')
    // Sources from bySource (ADR-0042 B3).
    expect(screen.getByText('Google search')).toBeTruthy()
    // "Paid online" stays removed (ADR-0042 §6).
    expect(screen.queryByText(/Paid online/i)).toBeNull()
  })

  it('empty period', async () => {
    mockFetch(() => ok({ range: '30d', current: { visits: 0, calls: 0, requests: 0, bookings: 0, paidOnlineCents: 0, bySource: {} }, previous: null, series: [] }))
    renderPage()
    await waitFor(() => expect(screen.getByText('No visits in this period yet.')).toBeTruthy())
  })

  it('error with retry', async () => {
    mockFetch(() => ({ status: 500, body: { error: 'Boom', code: 'INTERNAL' } }))
    renderPage()
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('Boom'))
  })
})
