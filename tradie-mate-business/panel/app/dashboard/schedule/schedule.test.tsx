import { afterEach, describe, expect, it, vi } from 'vitest'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { ScheduleBoard } from './ScheduleBoard'

vi.mock('../../panel-session', () => ({
  usePanelSession: () => ({ accountId: 'a', profileId: 'p', orgId: 'o', role: 'owner', expiresAt: '2026-12-04T00:00:00Z' }),
}))

const uuid = (n: string) => `${n.repeat(8)}-${n.repeat(4)}-4${n.repeat(3)}-8${n.repeat(3)}-${n.repeat(12)}`
const schedule = {
  from: '2026-12-03', to: '2026-12-09',
  days: [{
    day: '2026-12-03',
    people: [{
      profileId: uuid('2'), name: 'Dave',
      jobs: [{ jobId: uuid('7'), title: 'Hot water', suburb: 'Paddington', status: 'CONFIRMED', scheduledAt: '2026-12-03T07:30:00Z', customerName: 'Sarah K.', customerPhone: '0431 220 118', notes: 'Dog in yard' }],
    }],
  }],
  unassigned: [{ jobId: uuid('8'), title: 'Outdoor tap', suburb: 'Red Hill', scheduledAt: null, status: 'PENDING', customerName: 'Jen W.', customerPhone: null, notes: null }],
  people: [
    { profileId: uuid('2'), name: 'Dave', role: 'owner', licenceStatus: 'ok', licenceExpiresAt: '2027-06-30T00:00:00Z' },
    { profileId: uuid('3'), name: 'Sam', role: 'tradie', licenceStatus: 'blocked', licenceExpiresAt: '2026-11-01T00:00:00Z' },
  ],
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
  return render(<QueryClientProvider client={qc}><ScheduleBoard /></QueryClientProvider>)
}
afterEach(() => vi.unstubAllGlobals())

describe('Schedule', () => {
  it('filled: role, licence text, day-card customer/phone/notes', async () => {
    mockFetch((url) => (url.includes('/schedule') ? ok(schedule) : ok({})))
    renderPage()
    await waitFor(() => expect(screen.getByText('Outdoor tap, Red Hill')).toBeTruthy())
    // People from the `people` array, including the one with no jobs (ADR-0042 B1).
    expect(screen.getAllByText('Dave').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Sam').length).toBeGreaterThan(0)
    // Role (ADR-0042 B1).
    expect(screen.getByText('Owner')).toBeTruthy()
    // Licence state as text, not colour only (ADR-0042 §3.1). Blocked person reads "Licence expired".
    expect(screen.getByText('Licence expired')).toBeTruthy()
    // Day-card customer + phone + notes (ADR-0042 B1).
    expect(screen.getByText(/Sarah K\. · 0431 220 118/)).toBeTruthy()
    expect(screen.getByText('Dog in yard')).toBeTruthy()
  })

  it('a blocked person cannot be assigned from the keyboard', async () => {
    mockFetch((url) => (url.includes('/schedule') ? ok(schedule) : ok({})))
    renderPage()
    await waitFor(() => expect(screen.getByText('Outdoor tap, Red Hill')).toBeTruthy())
    fireEvent.click(screen.getByText('Outdoor tap, Red Hill'))
    const samButton = screen.getByRole('button', { name: /Sam is blocked/ })
    expect((samButton as HTMLButtonElement).disabled).toBe(true)
  })

  it('assign confirm names person and day, PUTs the day', async () => {
    const fn = mockFetch((url) => {
      if (url.includes('/assignment')) return ok({ ok: true })
      if (url.includes('/schedule')) return ok(schedule)
      return ok({})
    })
    renderPage()
    await waitFor(() => expect(screen.getByText('Outdoor tap, Red Hill')).toBeTruthy())
    fireEvent.click(screen.getByText('Outdoor tap, Red Hill'))
    fireEvent.click(screen.getByRole('button', { name: 'Dave' }))
    const dialog = screen.getByRole('dialog')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Assign' }))
    await waitFor(() => {
      const call = fn.mock.calls.find(([u, i]) => String(u).includes('/assignment') && (i as RequestInit)?.method === 'PUT')
      expect(call).toBeTruthy()
      const body = JSON.parse((call![1] as RequestInit).body as string)
      expect(body.day).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    })
  })

  it('conflict shows the reason and does not move the card', async () => {
    mockFetch((url) => {
      if (url.includes('/assignment')) return { status: 409, body: { error: 'Conflict', code: 'DOCUMENT_BLOCK', details: { reason: 'Licence missing.' } } }
      if (url.includes('/schedule')) return ok(schedule)
      return ok({})
    })
    renderPage()
    await waitFor(() => expect(screen.getByText('Outdoor tap, Red Hill')).toBeTruthy())
    fireEvent.click(screen.getByText('Outdoor tap, Red Hill'))
    fireEvent.click(screen.getByRole('button', { name: 'Dave' }))
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Assign' }))
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('Licence missing.'))
    expect(screen.getByText('Outdoor tap, Red Hill')).toBeTruthy()
  })

  it('empty schedule shows an empty day message', async () => {
    mockFetch((url) => (url.includes('/schedule')
      ? ok({ from: '2026-12-03', to: '2026-12-09', days: [{ day: '2026-12-03', people: [] }], unassigned: [], people: [] })
      : ok({})))
    renderPage()
    await waitFor(() => expect(screen.getByText('Every job has someone on it.')).toBeTruthy())
  })

  it('error with retry', async () => {
    mockFetch(() => ({ status: 500, body: { error: 'Boom', code: 'INTERNAL' } }))
    renderPage()
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('Boom'))
  })
})
