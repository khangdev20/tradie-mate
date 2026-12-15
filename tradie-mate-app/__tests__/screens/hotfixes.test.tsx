import React from 'react'
import { Alert, Linking } from 'react-native'
import ReactTestRenderer, { act } from 'react-test-renderer'
import { format } from 'date-fns'
import { SegmentedControl, ThemeProvider } from '@tradiemate/ui-native'
import api from '../../src/services/apiService'
import { NotificationsScreen } from '../../src/screens/notifications/NotificationsScreen'
import { ReviewsScreen } from '../../src/screens/reviews/ReviewsScreen'
import { TeamScreen } from '../../src/screens/team/TeamScreen'
import { EarningsScreen } from '../../src/screens/earnings/EarningsScreen'
import { SuppliesScreen } from '../../src/screens/supplies/SuppliesScreen'
import { DocumentsScreen } from '../../src/screens/documents/DocumentsScreen'
import { IntegrationsScreen } from '../../src/screens/integrations/IntegrationsScreen'
import { VoiceAgentScreen } from '../../src/screens/voice-agent/VoiceAgentScreen'
import { CalendarScreen } from '../../src/screens/calendar/CalendarScreen'
import { DashboardScreen } from '../../src/screens/dashboard/DashboardScreen'
import { JobListScreen } from '../../src/screens/jobs/JobListScreen'
import { JobDetailScreen } from '../../src/screens/jobs/JobDetailScreen'
import { InvoiceListScreen } from '../../src/screens/invoices/InvoiceListScreen'
import { InvoiceScreen } from '../../src/screens/invoices/InvoiceScreen'

type Renderer = ReactTestRenderer.ReactTestRenderer

jest.mock('../../src/services/apiService', () => ({
  __esModule: true,
  default: { get: jest.fn(), post: jest.fn(), patch: jest.fn(), put: jest.fn(), delete: jest.fn() },
}))
const mockQueue: any[] = []
jest.mock('../../src/hooks/useOfflineQueue', () => ({
  useOfflineQueue: () => ({ queue: mockQueue, addToQueue: jest.fn() }),
}))
jest.mock('../../src/hooks/useNetworkState', () => ({
  useNetworkState: () => ({ status: 'online', isConnected: true }),
}))
jest.mock('../../src/hooks/useEntitlements', () => ({
  useEntitlements: () => ({ isLimitReached: () => false, getEntitlement: () => true }),
}))
jest.mock('../../src/store/auth.store', () => ({ useAuthStore: () => ({ firstName: 'Dave' }) }))
jest.mock('../../src/services/location', () => ({
  startTracking: jest.fn(() => Promise.resolve()),
  stopTracking: jest.fn(() => Promise.resolve()),
  getCurrentPosition: jest.fn(() => Promise.resolve({ latitude: -27.4698, longitude: 153.0251 })),
}))
jest.mock('@react-native-community/geolocation', () => ({
  __esModule: true,
  default: {
    getCurrentPosition: (success: (p: unknown) => void) => success({ coords: { latitude: -27.4698, longitude: 153.0251 } }),
  },
}))
jest.mock('../../src/services/analytics', () => ({ trackEvent: jest.fn() }))
jest.mock('../../src/components/maps/TradieMapView', () => ({ TradieMapView: () => null }))
jest.mock('../../src/offline/repositories/jobRepository', () => ({
  saveLocalJobs: jest.fn(() => Promise.resolve()),
  getLocalJobs: jest.fn(() => Promise.resolve([])),
}))
jest.mock('../../src/offline/repositories/invoiceRepository', () => ({
  saveOfflineInvoice: jest.fn(() => Promise.resolve({ localId: 'l1', totalCents: 1000 })),
}))

const mockApi = api as unknown as { get: jest.Mock; post: jest.Mock }

/** The api client's interceptor returns the response body, so mocks resolve the body itself. */
const body = (data: unknown) => Promise.resolve({ success: true, data })

const DAY = 24 * 60 * 60 * 1000
const job = (over: Record<string, unknown> = {}) => ({
  id: 'j1',
  title: 'Fix leaking tap',
  address: '45 Bunnings Rd',
  status: 'IN_PROGRESS',
  scheduledAt: new Date().toISOString(),
  customerName: 'Sarah Wilson',
  ...over,
})

const STATS = { period: 'month', totalEarned: 0, jobsCount: 0, avgJobValue: 0, pendingPayout: 0, chartData: [] }

function serve(routes: Record<string, unknown>) {
  const all: Record<string, unknown> = { '/earnings/stats': STATS, '/jobs': { jobs: [] }, ...routes }
  mockApi.get.mockImplementation((url: string) => {
    const key = url.split('?')[0]
    return body(key in all ? all[key] : {})
  })
}

const navigation = { navigate: jest.fn(), goBack: jest.fn() }
const live: Renderer[] = []

async function render(node: React.ReactElement): Promise<Renderer> {
  let r: Renderer
  await act(async () => {
    r = ReactTestRenderer.create(<ThemeProvider scheme="light">{node}</ThemeProvider>)
  })
  live.push(r!)
  return r!
}

beforeEach(() => {
  jest.clearAllMocks()
  serve({})
})

afterEach(async () => {
  await act(async () => {
    live.forEach((r) => r.unmount())
  })
  live.length = 0
})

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

describe('screens read the response body once', () => {
  it('Notifications lists what the API returns', async () => {
    serve({
      '/notifications': {
        notifications: [
          { id: 'n1', type: 'NEW_REVIEW', title: 'New 5-star review', body: 'Nice', isRead: false, createdAt: new Date().toISOString() },
        ],
      },
    })
    const r = await render(<NotificationsScreen navigation={navigation} />)
    expect(hasText(r, 'New 5-star review')).toBe(true)
  })

  it('Reviews lists what the API returns', async () => {
    serve({ '/reviews': { reviews: [{ id: 'r1', rating: 5, body: 'Turned up on time', createdAt: new Date().toISOString() }] } })
    const r = await render(<ReviewsScreen navigation={navigation} />)
    expect(hasText(r, 'Turned up on time')).toBe(true)
  })

  it('Team lists what the API returns', async () => {
    serve({ '/admin/members': { members: [{ memberId: 'm1', tradieId: 't1', role: 'OWNER', firstName: 'Mia', lastName: 'Nguyen' }] } })
    const r = await render(<TeamScreen navigation={navigation} />)
    expect(hasText(r, 'Mia Nguyen')).toBe(true)
  })

  it('Supplies lists what the API returns', async () => {
    serve({
      '/supplies/search': {
        suppliers: [{ id: 's1', name: 'Reece Plumbing', address: '1 Pipe St', latitude: 0, longitude: 0, types: [], distanceMeters: 500, isTradeFocused: true }],
      },
    })
    const r = await render(<SuppliesScreen navigation={navigation} />)
    expect(hasText(r, 'Reece Plumbing')).toBe(true)
  })

  it('Earnings shows the totals the API returns', async () => {
    serve({ '/earnings/stats': { ...STATS, totalEarned: 123450, jobsCount: 7 } })
    const r = await render(<EarningsScreen navigation={navigation} />)
    expect(hasText(r, '$1,234.50')).toBe(true)
  })

  it('a successful early payout is reported as requested, not failed', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {})
    mockApi.post.mockImplementation(() => body({ payoutId: 'p1', amount: 5000, status: 'pending' }))
    const r = await render(<EarningsScreen navigation={navigation} />)
    const [button] = r.root.findAll(
      (n) => typeof n.props.onPress === 'function' && collectText(n.props.children).includes('Request Early Payout'),
    )
    await act(async () => {
      button.props.onPress()
    })
    const confirm = (alert.mock.calls[0][2] as any[]).find((b) => b.text === 'Confirm Payout')
    await act(async () => {
      await confirm.onPress()
    })
    expect(alert.mock.calls[1][0]).toBe('Payout Requested')
    expect(alert.mock.calls[1][1]).toContain('$50.00')
    alert.mockRestore()
  })
})

const PUSHED_SCREENS: [string, React.ComponentType<any>][] = [
  ['Notifications', NotificationsScreen],
  ['Documents', DocumentsScreen],
  ['Earnings', EarningsScreen],
  ['Reviews', ReviewsScreen],
  ['Team', TeamScreen],
  ['Supplies', SuppliesScreen],
  ['Integrations', IntegrationsScreen],
  ['VoiceAgent', VoiceAgentScreen],
  ['Calendar', CalendarScreen],
]

const pressBack = async (r: Renderer) => {
  const back = r.root.findAll((n) => n.props.accessibilityLabel === 'Back' && typeof n.props.onPress === 'function')
  expect(back.length).toBeGreaterThan(0)
  await act(async () => {
    back[0].props.onPress()
  })
}

describe('pushed screens have a way back', () => {
  it.each(PUSHED_SCREENS)('%s goes back once loaded', async (_name, Screen) => {
    const r = await render(<Screen navigation={navigation} />)
    await pressBack(r)
    expect(navigation.goBack).toHaveBeenCalledTimes(1)
  })

  it.each(PUSHED_SCREENS)('%s goes back while still loading', async (_name, Screen) => {
    mockApi.get.mockImplementation(() => new Promise(() => {}))
    const r = await render(<Screen navigation={navigation} />)
    await pressBack(r)
    expect(navigation.goBack).toHaveBeenCalledTimes(1)
  })
})

describe('invoice builder', () => {
  it('starts with no made-up line items or GST note', async () => {
    const r = await render(<InvoiceScreen navigation={navigation} route={{ params: {} }} />)
    // Each preset appears once, as its quick-add chip, and not again as a line item.
    expect(texts(r).filter((t) => t.includes('Labour 1hr')).length).toBe(
      texts(r).filter((t) => t.includes('Pipe fitting')).length,
    )
    expect(hasText(r, '$111.00')).toBe(false)
    expect(hasText(r, 'GST FREE')).toBe(false)
  })
})

describe('statuses are written as words', () => {
  const expectWords = (r: Renderer, words: string) => {
    expect(hasText(r, words)).toBe(true)
    expect(hasText(r, 'IN_PROGRESS')).toBe(false)
    expect(hasText(r, 'In_progress')).toBe(false)
  }

  it('JobList rows', async () => {
    serve({ '/jobs': { jobs: [job()] } })
    const r = await render(<JobListScreen navigation={navigation} />)
    expectWords(r, 'In progress')
  })

  it('Dashboard next job and later jobs', async () => {
    serve({
      '/tradies/dashboard': { jobs_today: 2, pending_invoices: 0, estimated_revenue_today_cents: 0, next_job: job() },
      '/jobs': { jobs: [job({ id: 'j2', status: 'ON_THE_WAY' })] },
    })
    const r = await render(<DashboardScreen navigation={navigation} />)
    // ADR-0057: Today follows Main.dc.html, which shows no status on the card or rows;
    // raw API enums must still never leak through.
    expect(hasText(r, 'Fix leaking tap')).toBe(true)
    expect(hasText(r, 'IN_PROGRESS')).toBe(false)
    expect(hasText(r, 'ON_THE_WAY')).toBe(false)
  })

  it('Dashboard Next Up shows the day when the job is not today', async () => {
    const tomorrow = new Date()
    tomorrow.setDate(tomorrow.getDate() + 1)
    tomorrow.setHours(9, 0, 0, 0)
    serve({
      '/tradies/dashboard': {
        jobs_today: 0,
        pending_invoices: 0,
        estimated_revenue_today_cents: 0,
        next_job: job({ status: 'PENDING', scheduledAt: tomorrow.toISOString() }),
      },
    })
    const r = await render(<DashboardScreen navigation={navigation} />)
    expect(texts(r)).toContain('Next job · Tomorrow')
    expect(texts(r)).toContain('9:00 AM')
    expect(
      r.root.findAll((n) => String(n.props.accessibilityLabel).startsWith('Next job Fix leaking tap, Tomorrow 9:00 AM')).length,
    ).toBeGreaterThan(0)
  })

  it('JobDetail header', async () => {
    serve({ '/jobs/j1': job() })
    const r = await render(<JobDetailScreen navigation={navigation} route={{ params: { jobId: 'j1' } }} />)
    expectWords(r, 'In progress')
  })

  it('Calendar day list', async () => {
    serve({ '/jobs': { jobs: [job()] } })
    const r = await render(<CalendarScreen navigation={navigation} />)
    expectWords(r, 'In progress · 45 Bunnings Rd')
  })

  it('InvoiceList rows', async () => {
    serve({
      '/invoices': {
        invoices: [{ id: 'i1', invoiceNumber: 'INV-1', status: 'OVERDUE', totalCents: 100, jobId: null, createdAt: new Date().toISOString(), dueAt: null, paidAt: null }],
      },
    })
    const r = await render(<InvoiceListScreen navigation={navigation} />)
    expect(texts(r)).toContain('Overdue')
    expect(texts(r)).not.toContain('OVERDUE')
  })
})

describe('job list date groups', () => {
  it('puts past jobs after the work still to come, under day headers', async () => {
    const lastWeek = new Date(Date.now() - 7 * DAY)
    const nextWeek = new Date(Date.now() + 7 * DAY)
    serve({
      '/jobs': {
        jobs: [
          job({ id: 'old', title: 'Done last week', status: 'COMPLETED', scheduledAt: lastWeek.toISOString() }),
          job({ id: 'next', title: 'Booked next week', status: 'PENDING', scheduledAt: nextWeek.toISOString() }),
        ],
      },
    })
    const r = await render(<JobListScreen navigation={navigation} />)
    await act(async () => {
      r.root.findByType(SegmentedControl).props.onChange('all')
    })
    // ADR-0057: Jobs.dc.html day headers, e.g. "Thu 26 Nov".
    const day = (d: Date) => format(d, 'EEE d MMM')
    const order = texts(r).filter((t) => [day(nextWeek), 'Booked next week', day(lastWeek), 'Done last week'].includes(t))
    expect(order).toEqual([day(nextWeek), 'Booked next week', day(lastWeek), 'Done last week'])
  })
})

describe('opening a screen in another tab keeps that tab’s home underneath', () => {
  // Without initial: false an unmounted tab starts on the target and never shows its own root.
  const nestedCalls = () => navigation.navigate.mock.calls.filter(([, params]) => params?.screen)
  const expectHomeKept = () => expect(nestedCalls().filter(([, params]) => params.initial !== false)).toEqual([])

  const pressables = (r: Renderer) =>
    r.root.findAll((n) => typeof n.type !== 'string' && typeof n.props.onPress === 'function')

  it('from Today', async () => {
    jest.spyOn(Linking, 'openURL').mockImplementation(() => Promise.resolve())
    serve({
      '/tradies/dashboard': { jobs_today: 2, pending_invoices: 0, estimated_revenue_today_cents: 0, next_job: job() },
      '/jobs': { jobs: [job({ id: 'j2' })] },
    })
    const r = await render(<DashboardScreen navigation={navigation} />)
    for (const node of pressables(r)) {
      await act(async () => {
        node.props.onPress()
      })
    }
    expect(nestedCalls().length).toBeGreaterThan(0)
    expectHomeKept()
  })

  it('from Calendar', async () => {
    serve({ '/jobs': { jobs: [job()] } })
    const r = await render(<CalendarScreen navigation={navigation} />)
    const [row] = pressables(r).filter((n) => collectText(n.props.children).includes('Fix leaking tap'))
    await act(async () => {
      row.props.onPress()
    })
    expect(nestedCalls().length).toBe(1)
    expectHomeKept()
  })
})
