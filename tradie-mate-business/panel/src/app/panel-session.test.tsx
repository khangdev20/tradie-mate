import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, render, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { PanelSession } from '../lib/api'

const sessionA: PanelSession = {
  accountId: 'acc-a',
  profileId: 'prof-a',
  orgId: 'org-a',
  role: 'owner',
  expiresAt: '2026-12-05T12:00:00Z',
  orgName: 'Org A',
}
const sessionB: PanelSession = {
  ...sessionA,
  profileId: 'prof-b',
  orgId: 'org-b',
  orgName: 'Org B',
}

let sessionResponse: PanelSession | (() => PanelSession) = sessionA
let sessionChangeHandler: ((conflict: boolean) => void) | null = null

vi.mock('next/navigation', () => ({
  usePathname: () => '/sites',
}))

vi.mock('../lib/api', async () => {
  const actual = await vi.importActual<typeof import('../lib/api')>('../lib/api')
  return {
    ...actual,
    getPanelSession: vi.fn(async () => (
      typeof sessionResponse === 'function' ? sessionResponse() : sessionResponse
    )),
    onPanelSessionChange: (handler: (conflict: boolean) => void) => {
      sessionChangeHandler = handler
      return () => { sessionChangeHandler = null }
    },
  }
})

import { PanelSessionGate } from './panel-session'

function renderGate(client: QueryClient) {
  return render(
    <QueryClientProvider client={client}>
      <PanelSessionGate urls={{ coreAuthUrl: 'http://core.test', webOrigin: 'http://web.test', panelOrigin: 'http://panel.test' }}>
        <p>panel body</p>
      </PanelSessionGate>
    </QueryClientProvider>,
  )
}

describe('PanelSessionGate cache clearing', () => {
  beforeEach(() => {
    sessionResponse = sessionA
    sessionChangeHandler = null
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      if (String(url).includes('/get-session')) return { ok: true, status: 200, json: async () => ({}) }
      if (String(url).includes('/sign-out')) return { ok: true, status: 200, json: async () => ({}) }
      return { ok: true, status: 200, json: async () => ({}) }
    }))
    // Avoid navigation side-effects in jsdom
    vi.stubGlobal('location', { ...window.location, replace: vi.fn(), pathname: '/sites', search: '', href: 'http://panel.test/sites' })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('clears the query cache when the signed-in identity changes', async () => {
    const client = new QueryClient()
    const clear = vi.spyOn(client, 'clear')
    client.setQueryData(['probe'], { kept: true })
    renderGate(client)

    await waitFor(() => expect(document.body.textContent).toContain('panel body'))
    clear.mockClear()

    sessionResponse = sessionB
    await act(async () => {
      sessionChangeHandler?.(false)
    })

    await waitFor(() => expect(clear).toHaveBeenCalled())
    expect(client.getQueryData(['probe'])).toBeUndefined()
  })

  it('clears the query cache on sign-out', async () => {
    const client = new QueryClient()
    const clear = vi.spyOn(client, 'clear')
    renderGate(client)
    await waitFor(() => expect(document.body.textContent).toContain('panel body'))

    clear.mockClear()
    client.setQueryData(['probe'], { kept: true })

    const menuButton = document.querySelector('button[aria-haspopup="menu"]') as HTMLButtonElement | null
    expect(menuButton).toBeTruthy()
    await act(async () => { menuButton!.click() })
    const signOut = Array.from(document.querySelectorAll('button')).find((b) => /Sign out/i.test(b.textContent ?? ''))
    expect(signOut).toBeTruthy()
    await act(async () => { signOut!.click() })

    await waitFor(() => expect(clear).toHaveBeenCalled())
    expect(client.getQueryData(['probe'])).toBeUndefined()
  })
})
