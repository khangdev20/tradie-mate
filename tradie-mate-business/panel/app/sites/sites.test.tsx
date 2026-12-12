import { afterEach, describe, expect, it, vi } from 'vitest'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import SitesPage from './page'

vi.mock('../panel-session', () => ({
  usePanelSession: () => ({ accountId: 'a', profileId: 'p', orgId: 'o', role: 'owner', expiresAt: '2026-12-04T00:00:00Z' }),
}))

const site = {
  id: '11111111-1111-4111-8111-111111111111',
  slug: 'daves-plumbing',
  templateId: 'clean',
  status: 'draft',
  publishedVersionId: null,
  draftRevision: 1,
  updatedAt: '2026-12-01T00:00:00Z',
}

function mockFetch(handler: (url: string, init?: RequestInit) => unknown) {
  const fn = vi.fn(async (url: string, init?: RequestInit) => ({
    ok: true, status: 200, json: async () => handler(url, init),
  }))
  vi.stubGlobal('fetch', fn)
  return fn
}

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(<QueryClientProvider client={qc}><SitesPage /></QueryClientProvider>)
}

afterEach(() => vi.unstubAllGlobals())

describe('Sites page', () => {
  it('shows loading then the filled list with build status', async () => {
    mockFetch((url) => {
      if (url.endsWith('/v1/sites')) return { sites: [site] }
      if (url.includes('/versions')) return { items: [{ id: '33333333-3333-4333-8333-333333333333', number: 1, status: 'building', createdAt: '2026-12-01T00:00:00Z' }], nextCursor: null }
      return {}
    })
    renderPage()
    expect(screen.getByRole('status', { name: /Loading your sites/i })).toBeTruthy()
    await waitFor(() => expect(screen.getByText('daves-plumbing')).toBeTruthy())
    await waitFor(() => expect(screen.getByText('Building')).toBeTruthy())
  })

  it('shows empty state', async () => {
    mockFetch((url) => (url.endsWith('/v1/sites') ? { sites: [] } : { items: [], nextCursor: null }))
    renderPage()
    await waitFor(() => expect(screen.getByText(/No sites yet/)).toBeTruthy())
  })

  it('shows error with retry', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 500, json: async () => ({ error: 'Boom', code: 'INTERNAL' }) })))
    renderPage()
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('Boom'))
    expect(screen.getByRole('button', { name: 'Retry' })).toBeTruthy()
  })

  it('publish requires confirm and sends an Idempotency-Key', async () => {
    const fn = mockFetch((url) => {
      if (url.endsWith('/v1/sites')) return { sites: [site] }
      if (url.includes('/versions')) return { items: [], nextCursor: null }
      if (url.includes('/publish')) return { versionId: '33333333-3333-4333-8333-333333333333', number: 1, status: 'queued' }
      return {}
    })
    renderPage()
    await waitFor(() => expect(screen.getByRole('button', { name: /Publish site daves-plumbing/ })).toBeTruthy())
    fireEvent.click(screen.getByRole('button', { name: /Publish site daves-plumbing/ }))
    expect(screen.getByRole('dialog')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Publish' }))
    await waitFor(() => {
      const call = fn.mock.calls.find(([u]) => String(u).includes('/publish'))
      expect(call).toBeTruthy()
      const headers = new Headers((call![1] as RequestInit).headers)
      expect(headers.get('Idempotency-Key')).toMatch(/[0-9a-f-]{36}/)
      expect(headers.get('If-Match')).toBe(String(site.draftRevision))
    })
  })
})