import { afterEach, describe, expect, it, vi } from 'vitest'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { ReviewBoard } from './ReviewBoard'

vi.mock('../../panel-session', () => ({
  usePanelSession: () => ({ accountId: 'a', profileId: 'p', orgId: 'o', role: 'owner', expiresAt: '2026-12-04T00:00:00Z' }),
}))

const uuid = (n: string) => `${n.repeat(8)}-${n.repeat(4)}-4${n.repeat(3)}-8${n.repeat(3)}-${n.repeat(12)}`
const summary = {
  averageRating: 4.8, count: 12, needsReplyCount: 2,
  distribution: [9, 2, 1, 0, 0],
  byProfile: [{ profileId: uuid('2'), name: 'Dave P.', count: 7 }, { profileId: uuid('3'), name: 'Sam T.', count: 5 }],
}
const review = {
  id: uuid('6'), rating: 5, body: 'Great work.', customerName: 'Sarah K.', reply: null, createdAt: '2026-12-01T00:00:00Z',
  profileId: uuid('2'), profileName: 'Dave P.', suburb: 'Paddington', jobTitle: 'Hot water unit',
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
  return render(<QueryClientProvider client={qc}><ReviewBoard /></QueryClientProvider>)
}
afterEach(() => vi.unstubAllGlobals())

describe('Reviews', () => {
  it('filled: row detail, tradie filter, all-reviews distribution, no auto-ask switch', async () => {
    mockFetch((url) => {
      if (url.includes('/reviews/summary')) return ok(summary)
      if (url.includes('/reviews')) return ok({ items: [review], nextCursor: null })
      return ok({})
    })
    renderPage()
    await waitFor(() => expect(screen.getByText('Great work.')).toBeTruthy())
    // Row detail: job, suburb, tradie (ADR-0042 B1).
    expect(screen.getByText(/Hot water unit · Paddington · Tradie: Dave P\./)).toBeTruthy()
    // Tradie filter chips from byProfile (ADR-0042 B1).
    expect(screen.getByRole('group', { name: 'Filter reviews by tradie' })).toBeTruthy()
    expect(screen.getByText('Sam T.')).toBeTruthy()
    // Distribution labelled over all reviews (ADR-0042 B1).
    expect(screen.getByRole('list', { name: 'Review ratings (all reviews)' })).toBeTruthy()
    // Auto-ask switch stays removed (ADR-0042 §6).
    expect(screen.queryByText(/Auto-ask/i)).toBeNull()
    expect(screen.queryByRole('switch')).toBeNull()
  })

  it('tradie filter asks the server for that profile only', async () => {
    const fn = mockFetch((url) => {
      if (url.includes('/reviews/summary')) return ok(summary)
      if (url.includes('/reviews')) return ok({ items: [review], nextCursor: null })
      return ok({})
    })
    renderPage()
    await waitFor(() => expect(screen.getByText('Sam T.')).toBeTruthy())
    fireEvent.click(screen.getByText('Sam T.'))
    await waitFor(() => {
      const call = fn.mock.calls.find(([u]) => /\/v1\/reviews\?.*profileId=/.test(String(u)))
      expect(call).toBeTruthy()
    })
  })

  it('reply confirm sends a key', async () => {
    const fn = mockFetch((url) => {
      if (url.includes('/reviews/summary')) return ok(summary)
      if (url.includes('/reply')) return ok({ ok: true })
      if (url.includes('/reviews')) return ok({ items: [review], nextCursor: null })
      return ok({})
    })
    renderPage()
    await waitFor(() => expect(screen.getByText('Great work.')).toBeTruthy())
    fireEvent.click(screen.getByRole('button', { name: 'Reply to Sarah K.' }))
    const dialog = screen.getByRole('dialog')
    fireEvent.change(within(dialog).getByLabelText('Reply to Sarah K.'), { target: { value: 'Thanks!' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Post reply' }))
    await waitFor(() => {
      const call = fn.mock.calls.find(([u, i]) => String(u).includes('/reply') && (i as RequestInit)?.method === 'PUT')
      expect(call).toBeTruthy()
      expect(new Headers((call![1] as RequestInit).headers).get('Idempotency-Key')).toMatch(/[0-9a-f-]{36}/)
    })
  })

  it('empty', async () => {
    mockFetch((url) => (url.includes('/reviews/summary') ? ok({ averageRating: null, count: 0, needsReplyCount: 0 }) : ok({ items: [], nextCursor: null })))
    renderPage()
    await waitFor(() => expect(screen.getByText('No reviews here yet.')).toBeTruthy())
  })

  it('error with retry', async () => {
    mockFetch(() => ({ status: 500, body: { error: 'Boom', code: 'INTERNAL' } }))
    renderPage()
    await waitFor(() => expect(screen.getAllByRole('alert').some((a) => a.textContent?.includes('Boom'))).toBe(true))
  })
})
