import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { CustomerDirectory } from './CustomerDirectory'

let role: 'owner' | 'manager' = 'owner'
vi.mock('../../panel-session', () => ({
  usePanelSession: () => ({ accountId: 'a', profileId: 'p', orgId: 'o', role, expiresAt: '2026-12-04T00:00:00Z' }),
}))
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams() }))

const customer = {
  id: '11111111-1111-4111-8111-111111111111',
  name: 'Sarah Kowalski', phone: '0431220118', suburb: 'Paddington', source: 'WEBSITE',
  jobsCount: 3, spentCents: 124000, lastJobAt: '2026-12-01T00:00:00Z',
  owedCents: 64000, overdueCents: 64000,
}
const detail = { ...customer, email: 'sarah@example.com', notes: 'Dog in yard.', address: null }
const historyJob = {
  jobId: '33333333-3333-4333-8333-333333333333', title: 'Hot water unit', status: 'COMPLETED',
  scheduledAt: '2026-11-28T00:00:00Z', completedAt: '2026-11-29T00:00:00Z',
  invoice: { number: 'INV 1051', status: 'OVERDUE', totalCents: 64000, owedCents: 64000 },
}
// Managers get the same customer with money redacted to null (ADR-0042 D11).
const managerCustomer = { ...customer, spentCents: null, owedCents: null, overdueCents: null }
const managerDetail = { ...detail, spentCents: null, owedCents: null, overdueCents: null }
const managerJob = { ...historyJob, invoice: { ...historyJob.invoice, totalCents: null, owedCents: null } }

function mockFetch(handler: (url: string, init?: RequestInit) => unknown) {
  const fn = vi.fn(async (url: string, init?: RequestInit) => ({ ok: true, status: 200, json: async () => handler(url, init) }))
  vi.stubGlobal('fetch', fn)
  return fn
}
function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(<QueryClientProvider client={qc}><CustomerDirectory /></QueryClientProvider>)
}
beforeEach(() => { role = 'owner' })
afterEach(() => vi.unstubAllGlobals())

describe('Customers directory', () => {
  it('filled list + balance + history from API', async () => {
    mockFetch((url) => {
      if (url.includes('/v1/customers/') && url.includes('/jobs')) return { items: [historyJob], nextCursor: null }
      if (url.includes('/v1/customers?') || url.endsWith('/v1/customers')) return { items: [customer], nextCursor: null }
      if (url.includes('/v1/customers/')) return detail
      return {}
    })
    renderPage()
    await waitFor(() => expect(screen.getAllByText('Sarah Kowalski').length).toBeGreaterThan(0))
    await waitFor(() => expect(screen.getByText('Dog in yard.')).toBeTruthy())
    // History region is wired (ADR-0042 B1).
    expect(screen.getByRole('heading', { name: 'History' })).toBeTruthy()
    await waitFor(() => expect(screen.getByText('Hot water unit')).toBeTruthy())
    expect(screen.getByText(/INV 1051/)).toBeTruthy()
    // Owner sees the balance (owed) in the detail.
    expect(screen.getByText(/overdue/)).toBeTruthy()
  })

  it('Owing filter asks the server for owing customers only', async () => {
    const fn = mockFetch((url) => {
      if (url.includes('/jobs')) return { items: [], nextCursor: null }
      if (url.includes('/v1/customers') && !url.includes('/v1/customers/')) return { items: [customer], nextCursor: null }
      if (url.includes('/v1/customers/')) return detail
      return {}
    })
    renderPage()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Owing' })).toBeTruthy())
    fireEvent.click(screen.getByRole('button', { name: 'Owing' }))
    await waitFor(() => {
      const call = fn.mock.calls.find(([u]) => /\/v1\/customers\?.*owing=true/.test(String(u)))
      expect(call).toBeTruthy()
    })
  })

  it('empty state', async () => {
    mockFetch(() => ({ items: [], nextCursor: null }))
    renderPage()
    await waitFor(() => expect(screen.getByText(/No customers match/)).toBeTruthy())
  })

  it('error with retry', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 500, json: async () => ({ error: 'Boom', code: 'INTERNAL' }) })))
    renderPage()
    await waitFor(() => expect(screen.getAllByRole('alert').some((a) => a.textContent?.includes('Boom'))).toBe(true))
  })

  it('manager sees no money: no Owing filter, no balance, redacted history amounts', async () => {
    role = 'manager'
    mockFetch((url) => {
      if (url.includes('/jobs')) return { items: [managerJob], nextCursor: null }
      if (url.includes('/v1/customers') && !url.includes('/v1/customers/')) return { items: [managerCustomer], nextCursor: null }
      if (url.includes('/v1/customers/')) return managerDetail
      return {}
    })
    renderPage()
    await waitFor(() => expect(screen.getAllByText('Sarah Kowalski').length).toBeGreaterThan(0))
    expect(screen.queryByRole('button', { name: 'Owing' })).toBeNull()
    expect(screen.queryByText('Owing')).toBeNull()
    expect(screen.queryByText(/overdue/)).toBeNull()
    await waitFor(() => expect(screen.getByText('Hot water unit')).toBeTruthy())
    // No invoice amount shown for a manager.
    expect(screen.queryByText('$640.00')).toBeNull()
  })

  it('note save goes through a confirm and PUTs', async () => {
    const fn = mockFetch((url) => {
      if (url.includes('/notes')) return { ok: true }
      if (url.includes('/jobs')) return { items: [], nextCursor: null }
      if (url.includes('/v1/customers') && !url.includes('/v1/customers/')) return { items: [customer], nextCursor: null }
      if (url.includes('/v1/customers/')) return detail
      return {}
    })
    renderPage()
    await waitFor(() => expect(screen.getByRole('button', { name: /Edit note/ })).toBeTruthy())
    fireEvent.click(screen.getByRole('button', { name: /Edit note/ }))
    const dialog = screen.getByRole('dialog')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save note' }))
    await waitFor(() => {
      const call = fn.mock.calls.find(([u, i]) => String(u).includes('/notes') && (i as RequestInit)?.method === 'PUT')
      expect(call).toBeTruthy()
    })
  })
})
