import React from 'react'
import { Share } from 'react-native'
import ReactTestRenderer, { act } from 'react-test-renderer'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { Fab, NavHeader, Pill, SearchField, StatusText, ThemeProvider } from '@tradiemate/ui-native'
import api from '../../src/services/apiService'
import { CustomersScreen } from '../../src/screens/customers/CustomersScreen'

type Renderer = ReactTestRenderer.ReactTestRenderer

jest.mock('../../src/services/apiService', () => ({
  __esModule: true,
  default: { get: jest.fn(), post: jest.fn(), patch: jest.fn(), delete: jest.fn() },
}))

jest.mock('@react-navigation/native', () => ({
  useIsFocused: () => true,
}))

jest.mock('../../src/store/auth.store', () => ({
  useAuthStore: (select: (s: unknown) => unknown) => select({ tradieId: 't1' }),
}))

const mockApi = api as unknown as { get: jest.Mock }
const navigation: any = { navigate: jest.fn(), goBack: jest.fn() }
const route: any = { key: 'Customers', name: 'Customers' }
const live: Array<{ r: Renderer; client: QueryClient }> = []

async function render(node: React.ReactElement, scheme: 'light' | 'dark' = 'light'): Promise<Renderer> {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })
  let r: Renderer
  await act(async () => {
    r = ReactTestRenderer.create(
      <QueryClientProvider client={client}>
        <ThemeProvider scheme={scheme}>{node}</ThemeProvider>
      </QueryClientProvider>,
    )
  })
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0))
  })
  live.push({ r: r!, client })
  return r!
}

const collectText = (children: any): string => {
  if (children == null) return ''
  if (typeof children === 'string' || typeof children === 'number') return String(children)
  if (Array.isArray(children)) return children.map(collectText).join('')
  if (children.props) return collectText(children.props.children)
  return ''
}
const texts = (r: Renderer) =>
  r.root.findAll((n) => String(n.type) === 'Text').map((n) => collectText(n.props.children))
const hasText = (r: Renderer, text: string) => texts(r).some((t) => t.includes(text))

beforeEach(() => {
  jest.clearAllMocks()
})

afterEach(async () => {
  await act(async () => {
    live.forEach(({ r, client }) => {
      r.unmount()
      client.clear()
    })
  })
  live.length = 0
})

const CUSTOMERS = [
  { id: 'c1', name: 'Tom Reilly', phone: '0412000111', suburb: 'Bardon', totalJobs: 3, source: 'BOOKING' },
  { id: 'c2', name: 'Sarah Jenkins', phone: '0412000222', suburb: 'Paddington', totalJobs: 2, source: 'MANUAL' },
]

describe('CustomersScreen (ADR-0051 Slice 1)', () => {
  it('renders dot+text status (no filled Pill badges) in light and dark mode', async () => {
    mockApi.get.mockResolvedValue({ success: true, data: { customers: CUSTOMERS } })

    for (const scheme of ['light', 'dark'] as const) {
      const r = await render(<CustomersScreen navigation={navigation} route={route} />, scheme)
      // ADR-0057: the on-app count is a dev-only sample (no real app-link flag yet).
      expect(hasText(r, '2 customers · 2 on the app')).toBe(true)
      expect(hasText(r, 'Tom Reilly')).toBe(true)
      expect(hasText(r, 'Sarah Jenkins')).toBe(true)
      expect(r.root.findAllByType(Pill)).toHaveLength(0)
      const statuses = r.root.findAllByType(StatusText)
      expect(statuses.some((s) => s.props.label === 'On the app' && s.props.tone === 'positive')).toBe(true)
      expect(hasText(r, 'Not invited')).toBe(true)
    }
  })

  it('opens the share sheet when Invite is pressed for a manual customer', async () => {
    mockApi.get.mockResolvedValue({ success: true, data: { customers: CUSTOMERS } })
    const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction' } as any)

    const r = await render(<CustomersScreen navigation={navigation} route={route} />)
    const invite = r.root.find(
      (n) => typeof n.type !== 'string' && n.props.accessibilityLabel === 'Invite Sarah Jenkins' && typeof n.props.onPress === 'function',
    )
    await act(async () => {
      await invite.props.onPress()
    })

    expect(share).toHaveBeenCalledWith(expect.objectContaining({ message: expect.stringContaining('Hi Sarah') }))
    share.mockRestore()
  })

  it('shows empty and error states', async () => {
    mockApi.get.mockResolvedValueOnce({ success: true, data: { customers: [] } })
    const empty = await render(<CustomersScreen navigation={navigation} route={route} />)
    expect(hasText(empty, 'No customers yet')).toBe(true)

    mockApi.get.mockRejectedValueOnce(new Error('offline'))
    const errored = await render(<CustomersScreen navigation={navigation} route={route} />)
    expect(hasText(errored, 'Could not load customers')).toBe(true)
  })
})

// ADR-0057: board re-sync.
describe('CustomersScreen board re-sync', () => {
  it('uses the board copy and puts Add customer in the header', async () => {
    mockApi.get.mockResolvedValue({ success: true, data: { customers: CUSTOMERS } })
    const r = await render(<CustomersScreen navigation={navigation} route={route} />)
    expect(r.root.findByType(SearchField).props.placeholder).toBe('Search name or suburb')
    expect(r.root.findByType(NavHeader).props.leadingLabel).toBe('Back to Account')
    expect(r.root.findAllByType(Fab)).toHaveLength(0)
    const add = r.root.find(
      (n) => typeof n.type !== 'string' && n.props.accessibilityLabel === 'Add customer' && typeof n.props.onPress === 'function',
    )
    await act(async () => {
      add.props.onPress()
    })
    expect(navigation.navigate).toHaveBeenCalledWith('CustomerDetail', {})
  })

  it('shows only the real total in release builds', async () => {
    const dev = (global as any).__DEV__
    ;(global as any).__DEV__ = false
    try {
      mockApi.get.mockResolvedValue({ success: true, data: { customers: CUSTOMERS } })
      const r = await render(<CustomersScreen navigation={navigation} route={route} />)
      expect(hasText(r, '2 customers')).toBe(true)
      expect(hasText(r, 'on the app ·')).toBe(false)
      expect(texts(r).some((t) => /\d+ on the app/.test(t))).toBe(false)
    } finally {
      ;(global as any).__DEV__ = dev
    }
  })
})
