import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import ReportsPage from './page'

let role: 'owner' | 'manager' = 'owner'
vi.mock('../../panel-session', () => ({
  usePanelSession: () => ({ accountId: 'a', profileId: 'p', orgId: 'o', role, expiresAt: '2026-12-04T00:00:00Z' }),
}))

const uuid = (n: string) => `${n.repeat(8)}-${n.repeat(4)}-4${n.repeat(3)}-8${n.repeat(3)}-${n.repeat(12)}`
const reports = {
  period: 'quarter', revenueCents: 3505000, jobsCount: 118, averageJobCents: 29500, repeatRate: 0.41,
  weeklyRevenueCents: [182000, 214000], basGstCollectedCents: 318636, basGstOnExpensesCents: 41200, exclusions: [],
  from: '2026-10-01', to: '2026-12-05', salesInclGstCents: 3855500, weeklySalesInclGstCents: [200200, 235400],
  bas: { from: '2026-10-01', to: '2026-12-05', salesInclGstCents: 3855500, gstCollectedCents: 318636, gstOnExpensesCents: 41200, basGstToPayCents: 277436 },
  previous: { from: '2026-07-01', to: '2026-09-05', revenueCents: 3075000, jobsCount: 101, averageJobCents: 30450, repeatRate: 0.37 },
  byProfile: [
    { profileId: uuid('2'), name: 'Dave P.', revenueCents: 2100000 },
    { profileId: null, name: null, revenueCents: 1405000 },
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
function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(<QueryClientProvider client={qc}><ReportsPage /></QueryClientProvider>)
}
beforeEach(() => { role = 'owner' })
afterEach(() => vi.unstubAllGlobals())

describe('Reports', () => {
  it('filled: comparison notes, BAS quarter, GST to pay, By person, tax-advice note', async () => {
    mockFetch(() => ({ body: reports }))
    renderPage()
    await waitFor(() => expect(screen.getAllByText('$35,050.00').length).toBeGreaterThan(0))
    expect(screen.getByText('118')).toBeTruthy()
    // Comparison note worded (ADR-0042 B4). 3505000 vs 3075000 = +14%.
    expect(screen.getByText('Up 14% on last period')).toBeTruthy()
    // BAS quarter: "GST to pay so far" from basGstToPayCents (ADR-0042 B2).
    expect(screen.getByText('GST to pay so far')).toBeTruthy()
    expect(screen.getByText('$2,774.36')).toBeTruthy()
    // By person (ADR-0042 B5).
    expect(screen.getByText('By person')).toBeTruthy()
    expect(screen.getByText('Dave P.')).toBeTruthy()
    expect(screen.getByText('No one assigned')).toBeTruthy()
    // Guide-only disclaimer (ADR-0042 §3.3, decision 3).
    expect(screen.getByText(/guide only, not tax advice/i)).toBeTruthy()
    expect(screen.getByText(/monthly lodgers are not covered/i)).toBeTruthy()
  })

  it('empty weekly renders without crash', async () => {
    mockFetch(() => ({ body: { ...reports, weeklyRevenueCents: [], byProfile: [] } }))
    renderPage()
    await waitFor(() => expect(screen.getByText('Revenue each week')).toBeTruthy())
    expect(screen.getByText('No revenue to split yet.')).toBeTruthy()
  })

  it('not GST registered: no BAS figure, shows why', async () => {
    mockFetch(() => ({ body: { ...reports, bas: null } }))
    renderPage()
    await waitFor(() => expect(screen.getByText(/Not registered for GST/)).toBeTruthy())
  })

  it('error with retry', async () => {
    mockFetch(() => ({ status: 500, body: { error: 'Boom', code: 'INTERNAL' } }))
    renderPage()
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('Boom'))
  })

  it('manager is refused: reports are owner only', async () => {
    role = 'manager'
    mockFetch(() => ({ status: 403, body: { error: 'Only the owner can see reports', code: 'FORBIDDEN_ROLE' } }))
    renderPage()
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('owner'))
  })
})
