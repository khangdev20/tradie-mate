import { afterEach, describe, expect, it, vi } from 'vitest'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { ScheduleBoard } from './schedule/ScheduleBoard'

vi.mock('../panel-session', () => ({
  usePanelSession: () => ({ accountId: 'a', profileId: 'p', orgId: 'o', role: 'owner', expiresAt: '2026-12-04T00:00:00Z' }),
}))

const uuid = (n: string) => `${n.repeat(8)}-${n.repeat(4)}-4${n.repeat(3)}-8${n.repeat(3)}-${n.repeat(12)}`
const schedule = {
  from: '2026-12-03', to: '2026-12-09',
  days: [{ day: '2026-12-03', people: [{ profileId: uuid('2'), name: 'Dave', jobs: [{ jobId: uuid('7'), title: 'Hot water', suburb: 'Paddington', status: 'CONFIRMED', scheduledAt: '2026-12-03T07:30:00Z' }] }] }],
  unassigned: [{ jobId: uuid('8'), title: 'Outdoor tap', suburb: 'Red Hill', scheduledAt: null, status: 'PENDING' }],
}

function mockFetch(handler: (url: string, init?: RequestInit) => { body?: unknown; status?: number }) {
  const fn = vi.fn(async (url: string, init?: RequestInit) => {
    const r = handler(url, init)
    const status = r.status ?? 200
    return { ok: status < 400, status, json: async () => r.body ?? {} }
  })
  vi.stubGlobal('fetch', fn)
  return fn
}
const ok = (body: unknown) => ({ body })
function renderPage(node: React.ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(<QueryClientProvider client={qc}>{node}</QueryClientProvider>)
}
afterEach(() => vi.unstubAllGlobals())

describe('Schedule', () => {
  it('grid + unassigned + assign confirm', async () => {
    const fn = mockFetch((url) => {
      if (url.includes('/assignment')) return ok({ ok: true })
      if (url.includes('/schedule')) return ok(schedule)
      return ok({})
    })
    renderPage(<ScheduleBoard />)
    await waitFor(() => expect(screen.getByText('Outdoor tap, Red Hill')).toBeTruthy())
    fireEvent.click(screen.getByText('Outdoor tap, Red Hill'))
    fireEvent.click(screen.getByRole('button', { name: 'Dave' }))
    const dialog = screen.getByRole('dialog')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Assign' }))
    await waitFor(() => {
      const call = fn.mock.calls.find(([u, i]) => String(u).includes('/assignment') && (i as RequestInit)?.method === 'PUT')
      expect(call).toBeTruthy()
    })
  })
  it('conflict shows reason and does not move the card', async () => {
    mockFetch((url) => {
      if (url.includes('/assignment')) return { status: 409, body: { error: 'Conflict', code: 'DOCUMENT_BLOCK', details: { reason: 'Licence missing.' } } }
      if (url.includes('/schedule')) return ok(schedule)
      return ok({})
    })
    renderPage(<ScheduleBoard />)
    await waitFor(() => expect(screen.getByText('Outdoor tap, Red Hill')).toBeTruthy())
    fireEvent.click(screen.getByText('Outdoor tap, Red Hill'))
    fireEvent.click(screen.getByRole('button', { name: 'Dave' }))
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Assign' }))
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('Licence missing.'))
    expect(screen.getByText('Outdoor tap, Red Hill')).toBeTruthy()
  })
})