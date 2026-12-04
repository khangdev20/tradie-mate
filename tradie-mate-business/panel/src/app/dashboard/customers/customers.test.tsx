import { afterEach, describe, expect, it, vi } from 'vitest'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { CustomerDirectory } from './CustomerDirectory'

vi.mock('../../panel-session', () => ({
  usePanelSession: () => ({ accountId: 'a', profileId: 'p', orgId: 'o', role: 'owner', expiresAt: '2026-12-04T00:00:00Z' }),
}))

const customer = {
  id: '11111111-1111-4111-8111-111111111111',
  name: 'Sarah Kowalski', phone: '0431220118', suburb: 'Paddington', source: 'WEBSITE',
  jobsCount: 3, spentCents: 124000, lastJobAt: '2026-12-01T00:00:00Z',
}
const detail = { ...customer, email: 'sarah@example.com', notes: 'Dog in yard.', address: null }

function mockFetch(handler: (url: string, init?: RequestInit) => unknown) {
  const fn = vi.fn(async (url: string, init?: RequestInit) => ({ ok: true, status: 200, json: async () => handler(url, init) }))
  vi.stubGlobal('fetch', fn)
  return fn
}
function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(<QueryClientProvider client={qc}><CustomerDirectory /></QueryClientProvider>)
}
afterEach(() => vi.unstubAllGlobals())

describe('Customers directory', () => {
  it('filled list + detail from API, no invented balance/history', async () => {
    mockFetch((url) => {
      if (url.endsWith('/v1/customers')) return { items: [customer], nextCursor: null }
      if (url.includes('/v1/customers/')) return detail
      return {}
    })
    renderPage()
    await waitFor(() => expect(screen.getAllByText('Sarah Kowalski').length).toBeGreaterThan(0))
    await waitFor(() => expect(screen.getByText('Dog in yard.')).toBeTruthy())
    expect(screen.queryByText('History')).toBeNull()
    expect(screen.queryByText('Owing')).toBeNull()
  })

  it('empty state', async () => {
    mockFetch(() => ({ items: [], nextCursor: null }))
    renderPage()
    await waitFor(() => expect(screen.getByText(/No customers match/)).toBeTruthy())
  })

  it('error with retry', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 500, json: async () => ({ error: 'Boom', code: 'INTERNAL' }) })))
    renderPage()
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('Boom'))
  })

  it('note save goes through a confirm and PUTs', async () => {
    const fn = mockFetch((url) => {
      if (url.endsWith('/v1/customers')) return { items: [customer], nextCursor: null }
      if (url.includes('/notes')) return { ok: true }
      if (url.includes('/v1/customers/')) return detail
      return {}
    })
    renderPage()
    await waitFor(() => expect(screen.getByRole('button', { name: /Edit note/ })).toBeTruthy())
    fireEvent.click(screen.getByRole('button', { name: /Edit note/ }))
    expect(screen.getByRole('dialog')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Save note' }))
    await waitFor(() => {
      const call = fn.mock.calls.find(([u, i]) => String(u).includes('/notes') && (i as RequestInit)?.method === 'PUT')
      expect(call).toBeTruthy()
    })
  })
})