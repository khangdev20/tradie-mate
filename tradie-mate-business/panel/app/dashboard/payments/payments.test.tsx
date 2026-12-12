import { afterEach, describe, expect, it, vi } from 'vitest'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import PaymentsPage from './page'

vi.mock('../../panel-session', () => ({
  usePanelSession: () => ({ accountId: 'a', profileId: 'p', orgId: 'o', role: 'owner', expiresAt: '2026-12-04T00:00:00Z' }),
}))

const summary = { owedCents: 342000, overdueCents: 86000, paidThisMonthCents: 1248000, gstCents: 113455, nextPayoutCents: 412000, nextPayoutAt: '2026-12-07T00:00:00Z', invoiceCount: 41, owedCount: 7, overdueCount: 2 }
const invoice = {
  id: '22222222-2222-4222-8222-222222222222', number: 'INV 1051', status: 'OVERDUE',
  totalCents: 64000, gstCents: 5818, customerName: 'Hamilton Cafe', dueAt: '2026-11-12T00:00:00Z', paidAt: null,
  profileId: '33333333-3333-4333-8333-333333333333', profileName: 'Dave P.',
}

function mockFetch(handler: (url: string, init?: RequestInit) => unknown) {
  const fn = vi.fn(async (url: string, init?: RequestInit) => ({ ok: true, status: 200, json: async () => handler(url, init) }))
  vi.stubGlobal('fetch', fn)
  return fn
}
function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(<QueryClientProvider client={qc}><PaymentsPage /></QueryClientProvider>)
}
afterEach(() => vi.unstubAllGlobals())

describe('Payments', () => {
  it('summary tiles + invoices with tradie column and total count', async () => {
    mockFetch((url) => {
      if (url.endsWith('/payments/summary')) return summary
      if (url.includes('/payments/invoices')) return { items: [invoice], nextCursor: '22222222-2222-4222-8222-222222222222' }
      return {}
    })
    renderPage()
    await waitFor(() => expect(screen.getByText('$3,420.00')).toBeTruthy())
    await waitFor(() => expect(screen.getByText('INV 1051')).toBeTruthy())
    expect(screen.getByText('Hamilton Cafe')).toBeTruthy()
    // Tradie column (ADR-0042 B1).
    expect(screen.getByText('Dave P.')).toBeTruthy()
    // Total count from the summary (ADR-0042 B2).
    await waitFor(() => expect(screen.getByText(/Showing 1 of 41 invoices/)).toBeTruthy())
  })

  it('empty invoices', async () => {
    mockFetch((url) => (url.endsWith('/payments/summary') ? { ...summary, invoiceCount: 0 } : { items: [], nextCursor: null }))
    renderPage()
    // ADR-0045: empty list uses the shared EmptyState card, not a "Showing 0 of 0" footer.
    await waitFor(() => expect(screen.getByText('No invoices yet')).toBeTruthy())
  })

  it('error with retry', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 500, json: async () => ({ error: 'Boom', code: 'INTERNAL' }) })))
    renderPage()
    // Summary and invoices both fail, so each shows its own alert.
    await waitFor(() => expect(screen.getAllByRole('alert').some((alert) => alert.textContent?.includes('Boom'))).toBe(true))
  })

  it('remind requires confirm and sends Idempotency-Key', async () => {
    const fn = mockFetch((url) => {
      if (url.endsWith('/payments/summary')) return summary
      if (url.includes('/remind')) return { ok: true, sent: true }
      if (url.includes('/payments/invoices')) return { items: [invoice], nextCursor: null }
      return {}
    })
    renderPage()
    await waitFor(() => expect(screen.getAllByRole('button', { name: 'Send reminder' })[0]).toBeTruthy())
    fireEvent.click(screen.getAllByRole('button', { name: 'Send reminder' })[0])
    const dialog = screen.getByRole('dialog')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Send reminder' }))
    await waitFor(() => {
      const call = fn.mock.calls.find(([u]) => String(u).includes('/remind'))
      expect(call).toBeTruthy()
      const headers = new Headers((call![1] as RequestInit).headers)
      expect(headers.get('Idempotency-Key')).toMatch(/[0-9a-f-]{36}/)
    })
  })

  it('payouts view is labelled sample', async () => {
    mockFetch((url) => (url.endsWith('/payments/summary') ? summary : { items: [], nextCursor: null }))
    renderPage()
    await waitFor(() => expect(screen.getByText('Payouts')).toBeTruthy())
    fireEvent.click(screen.getByText('Payouts'))
    expect(screen.getByText('Sample data')).toBeTruthy()
  })

  it('no Stripe fee footer (stays removed, ADR-0042 §6)', async () => {
    mockFetch((url) => {
      if (url.endsWith('/payments/summary')) return summary
      if (url.includes('/payments/invoices')) return { items: [invoice], nextCursor: null }
      return {}
    })
    renderPage()
    await waitFor(() => expect(screen.getByText('INV 1051')).toBeTruthy())
    expect(screen.queryByText(/Stripe fee/i)).toBeNull()
    expect(screen.queryByText(/processing fee/i)).toBeNull()
  })

  it('manager is refused: payments reads are owner only', async () => {
    // Business returns 403 for a manager (ADR-0042 D11); the screen surfaces the error.
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 403, json: async () => ({ error: 'Only the owner can see payments', code: 'FORBIDDEN_ROLE' }) })))
    renderPage()
    await waitFor(() => expect(screen.getAllByRole('alert').some((a) => a.textContent?.includes('owner'))).toBe(true))
  })
})