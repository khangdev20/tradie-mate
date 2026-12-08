import { afterEach, describe, expect, it, vi } from 'vitest'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import { TemplateCatalog } from './TemplateCatalog'

vi.mock('../../../panel-session', () => ({
  usePanelSession: () => ({ accountId: 'a', profileId: 'p', orgId: 'o', role: 'owner', expiresAt: '2026-12-04T00:00:00Z' }),
}))

const templates = {
  templates: [
    { id: 'clean', name: 'Clean', trades: [], tier: 'free', previewImages: [], owned: true, description: 'Plain and quick to read.', priceCents: 0, currency: 'AUD', current: true },
    { id: 'photo-first', name: 'Photo first', trades: ['Carpenter'], tier: 'free', previewImages: [], owned: true, description: 'A large photo at the top.', priceCents: 0, currency: 'AUD', current: false },
    { id: 'harbour', name: 'Harbour', trades: ['Plumber'], tier: 'paid', previewImages: [], owned: false, description: 'Bold colour band.', priceCents: 900, currency: 'AUD', current: false },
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
  return render(<QueryClientProvider client={qc}><TemplateCatalog /></QueryClientProvider>)
}
afterEach(() => vi.unstubAllGlobals())

describe('Templates store', () => {
  it('filled: the three real templates with description and price, NO "inc GST" label', async () => {
    mockFetch(() => ok(templates))
    renderPage()
    await waitFor(() => expect(screen.getByText('Clean')).toBeTruthy())
    expect(screen.getByText('Photo first')).toBeTruthy()
    expect(screen.getByText('Harbour')).toBeTruthy()
    // Description (ADR-0042 B3).
    expect(screen.getByText('Bold colour band.')).toBeTruthy()
    // Paid price shown, but never with "inc GST" (ADR-0042 decision 7).
    expect(screen.getByText((_t, el) => el?.textContent === '$9.00 one-off')).toBeTruthy()
    expect(screen.queryByText(/inc GST/i)).toBeNull()
    // The current template is marked "In use", not invented.
    expect(screen.getByText('In use')).toBeTruthy()
  })

  it('empty catalogue', async () => {
    mockFetch(() => ok({ templates: [] }))
    renderPage()
    await waitFor(() => expect(screen.getByText('No templates for this trade yet')).toBeTruthy())
  })

  it('error with retry', async () => {
    mockFetch(() => ({ status: 500, body: { error: 'Boom', code: 'INTERNAL' } }))
    renderPage()
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('Boom'))
  })
})
