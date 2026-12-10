import { afterEach, describe, expect, it, vi } from 'vitest'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { isOsPanelRoute } from '@tradiemate/ui'
import { DomainSetup } from './DomainSetup'

const state = vi.hoisted(() => ({ role: 'owner' as 'owner' | 'manager' }))
vi.mock('../../panel-session', () => ({
  usePanelSession: () => ({ accountId: 'a', profileId: 'p', orgId: 'o', role: state.role, expiresAt: '2026-12-04T00:00:00Z' }),
}))

const siteId = '11111111-1111-4111-8111-111111111111'
const domain = (status: string) => ({
  id: '22222222-2222-4222-8222-222222222222',
  hostname: 'davesplumbing.com.au',
  status,
  sslStatus: null,
  errorCode: null,
  isPrimary: status === 'active',
  dnsRecords: [{ type: 'A', name: '@', value: '203.0.113.10' }, { type: 'TXT', name: '_tradiemate', value: 'tm-verify=x' }],
  lastCheckedAt: null,
  verifiedAt: status === 'active' ? '2026-12-01T00:00:00Z' : null,
})

function mockFetch(domainsBody: unknown, opts?: { status?: number; code?: string; details?: unknown; verify?: unknown }) {
  const fn = vi.fn(async (url: string) => {
    if (url.endsWith('/v1/sites')) return { ok: true, status: 200, json: async () => ({ sites: [{ id: siteId, slug: 's', templateId: 'clean', status: 'draft', publishedVersionId: null, draftRevision: 1, updatedAt: '2026-12-01T00:00:00Z' }] }) }
    if (url.includes('/verify')) {
      const v = opts?.verify
      if (v && typeof v === 'object' && 'error' in (v as object)) return { ok: false, status: 429, json: async () => v }
      return { ok: true, status: 200, json: async () => domain('verifying') }
    }
    if (url.includes('/domains')) {
      if (opts?.status && opts.status >= 400) return { ok: false, status: opts.status, json: async () => ({ error: 'err', code: opts.code, details: opts.details }) }
      return { ok: true, status: 200, json: async () => domainsBody }
    }
    return { ok: true, status: 200, json: async () => ({}) }
  })
  vi.stubGlobal('fetch', fn)
  return fn
}

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(<QueryClientProvider client={qc}><DomainSetup /></QueryClientProvider>)
}

afterEach(() => { vi.unstubAllGlobals(); state.role = 'owner' })

describe('Domain setup (real flow)', () => {
  it('uses the compact control-panel shell like the other sidebar screens (ADR-0048)', () => {
    expect(isOsPanelRoute('/dashboard/domain')).toBe(true)
  })

  it('forbidden for manager', async () => {
    state.role = 'manager'
    mockFetch({ items: [] })
    renderPage()
    expect(screen.getByRole('alert').textContent).toContain('Only the owner can manage domains.')
  })

  it('plan-missing upsell', async () => {
    mockFetch(null, { status: 402, code: 'PLAN_MISSING' })
    renderPage()
    await waitFor(() => expect(screen.getByRole('link', { name: 'View plans' })).toBeTruthy())
  })

  it('empty shows the enter-domain form', async () => {
    mockFetch({ items: [] })
    renderPage()
    await waitFor(() => expect(screen.getByText('What is your web address?')).toBeTruthy())
  })

  it('pending shows API DNS records and never claims live', async () => {
    mockFetch({ items: [domain('pending')] })
    renderPage()
    await waitFor(() => expect(screen.getByText('203.0.113.10')).toBeTruthy())
    expect(screen.getByText('Waiting for DNS')).toBeTruthy()
    expect(screen.queryByText('DOMAIN LIVE')).toBeNull()
  })

  it('active (API says so) shows DOMAIN LIVE', async () => {
    mockFetch({ items: [domain('active')] })
    renderPage()
    await waitFor(() => expect(screen.getByText('DOMAIN LIVE')).toBeTruthy())
    expect(screen.getAllByRole('heading', { name: 'davesplumbing.com.au' })).toHaveLength(1)
  })

  it('verify rate-limit shows retry time', async () => {
    mockFetch({ items: [domain('pending')] }, { verify: { error: 'Domain verify is rate limited', code: 'RATE_LIMITED', details: { retryAfterSec: 42 } } })
    renderPage()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Check records' })).toBeTruthy())
    fireEvent.click(screen.getByRole('button', { name: 'Check records' }))
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('Try again in 42s.'))
  })
})