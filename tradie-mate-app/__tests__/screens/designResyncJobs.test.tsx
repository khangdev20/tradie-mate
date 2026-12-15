// ADR-0057 — Today, Jobs, Job detail, New job and Inbox follow their boards again.
import React from 'react'
import { Alert, Linking } from 'react-native'
import ReactTestRenderer, { act } from 'react-test-renderer'
import { format } from 'date-fns'
import { SlideAction, StatStrip, ThemeProvider } from '@tradiemate/ui-native'
import api from '../../src/services/apiService'
import { DashboardScreen } from '../../src/screens/dashboard/DashboardScreen'
import { JobListScreen, jobDayLabel, jobSubtitle, jobSuburb } from '../../src/screens/jobs/JobListScreen'
import { JobDetailScreen } from '../../src/screens/jobs/JobDetailScreen'
import { NewJobScreen } from '../../src/screens/jobs/NewJobScreen'
import { NotificationsScreen, notificationTarget } from '../../src/screens/notifications/NotificationsScreen'

type Renderer = ReactTestRenderer.ReactTestRenderer

jest.mock('../../src/services/apiService', () => ({
  __esModule: true,
  default: { get: jest.fn(), post: jest.fn(), patch: jest.fn(), put: jest.fn(), delete: jest.fn() },
}))
// A stable array: screens reload when the queue changes identity.
const mockQueue: any[] = []
jest.mock('../../src/hooks/useOfflineQueue', () => ({
  useOfflineQueue: () => ({ queue: mockQueue, addToQueue: jest.fn() }),
}))
jest.mock('../../src/hooks/useNetworkState', () => ({
  useNetworkState: () => ({ status: 'online', isConnected: true }),
}))
jest.mock('../../src/hooks/useEntitlements', () => ({ useEntitlements: () => ({ isLimitReached: () => false }) }))
jest.mock('../../src/store/auth.store', () => ({ useAuthStore: () => ({ firstName: 'Dave' }) }))
jest.mock('../../src/services/location', () => ({
  startTracking: jest.fn(() => Promise.resolve()),
  stopTracking: jest.fn(() => Promise.resolve()),
  getCurrentPosition: jest.fn(() => Promise.reject(new Error('no gps in tests'))),
}))
jest.mock('../../src/services/analytics', () => ({ trackEvent: jest.fn() }))
jest.mock('../../src/components/maps/TradieMapView', () => ({ TradieMapView: () => null }))
jest.mock('../../src/offline/repositories/jobRepository', () => ({
  saveLocalJobs: jest.fn(() => Promise.resolve()),
  getLocalJobs: jest.fn(() => Promise.resolve([])),
}))

const mockApi = api as unknown as { get: jest.Mock; post: jest.Mock; patch: jest.Mock }
const body = (data: unknown) => Promise.resolve({ success: true, data })

function serve(routes: Record<string, unknown>) {
  const all: Record<string, unknown> = { '/jobs': { jobs: [] }, '/notifications': { notifications: [] }, ...routes }
  mockApi.get.mockImplementation((url: string) => {
    const key = url.split('?')[0]
    return body(key in all ? all[key] : {})
  })
}

const navigation = { navigate: jest.fn(), goBack: jest.fn() }
const live: Renderer[] = []

async function render(node: React.ReactElement, scheme: 'light' | 'dark' = 'light'): Promise<Renderer> {
  let r: Renderer
  await act(async () => {
    r = ReactTestRenderer.create(<ThemeProvider scheme={scheme}>{node}</ThemeProvider>)
  })
  live.push(r!)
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
const pressable = (r: Renderer, name: string) =>
  r.root.findAll(
    (n) => typeof n.props.onPress === 'function' && (n.props.accessibilityLabel === name || n.props.label === name),
  )[0]
const press = async (r: Renderer, name: string) => {
  const target = pressable(r, name)
  expect(target).toBeDefined()
  await act(async () => {
    await target.props.onPress()
  })
}

/** Today at hh:mm, or `days` from today. */
const at = (hour: number, minute = 0, days = 0) => {
  const d = new Date()
  d.setDate(d.getDate() + days)
  d.setHours(hour, minute, 0, 0)
  return d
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

describe('row helpers', () => {
  it('uses the API suburb, else the part of the address after the street', () => {
    expect(jobSuburb({ suburb: 'Bondi', address: '1 Pipe St, Coogee NSW 2034' })).toBe('Bondi')
    expect(jobSuburb({ address: '14 Cleveland St, Paddington QLD 4064' })).toBe('Paddington')
    expect(jobSuburb({ address: '45 Bunnings Rd, Fortitude Valley QLD' })).toBe('Fortitude Valley')
    expect(jobSuburb({ address: '3 Lane St, New Farm, QLD 4005, Australia' })).toBe('New Farm')
    expect(jobSuburb({ address: '14 Cleveland St' })).toBeNull()
  })

  it('writes the row subtitle as "Suburb · Customer"', () => {
    expect(jobSubtitle({ address: '14 Cleveland St, Paddington QLD 4064', customerName: 'Sarah K.' })).toBe('Paddington · Sarah K.')
    expect(jobSubtitle({ address: '14 Cleveland St', customerName: 'Sarah K.' })).toBe('Sarah K.')
  })

  it('labels days as the board does', () => {
    expect(jobDayLabel(at(9))).toBe(`Today · ${format(at(9), 'EEE d MMM')}`)
    expect(jobDayLabel(at(9, 0, 1))).toBe(`Tomorrow · ${format(at(9, 0, 1), 'EEE d MMM')}`)
    expect(jobDayLabel(at(9, 0, 2))).toBe(format(at(9, 0, 2), 'EEE d MMM'))
  })
})

describe('Jobs follows Jobs.dc.html', () => {
  const soon = new Date(Date.now() + 40 * 60 * 1000 + 30 * 1000)
  const sameDay = soon.getDate() === new Date().getDate()

  it('groups by day, sorts by time and marks the soonest job as next', async () => {
    serve({
      '/jobs': {
        jobs: [
          // API order is newest-created first, not by time.
          { id: 'c', title: 'Gutter clean', address: '2 Rd, Bronte NSW', customerName: 'Kim L.', status: 'UPCOMING', scheduledAt: at(15, 0, 2).toISOString(), estimatedDurationMin: 60 },
          { id: 'b', title: 'Switchboard check', address: '9 St, Coogee NSW', customerName: 'Dan P.', status: 'UPCOMING', scheduledAt: at(9, 0, 1).toISOString(), estimatedDurationMin: 60 },
          { id: 'a', title: 'Blocked drain, Kitchen', address: '14 Cleveland St, Paddington QLD 4064', customerName: 'Sarah K.', status: 'UPCOMING', scheduledAt: soon.toISOString(), estimatedDurationMin: 60 },
        ],
      },
    })
    const r = await render(<JobListScreen navigation={navigation} />)
    const order = texts(r).filter((t) => ['Blocked drain, Kitchen', 'Switchboard check', 'Gutter clean'].includes(t))
    expect(order).toEqual(['Blocked drain, Kitchen', 'Switchboard check', 'Gutter clean'])
    expect(hasText(r, 'Paddington · Sarah K.')).toBe(true)
    expect(hasText(r, 'Confirmed')).toBe(true)
    expect(hasText(r, 'Upcoming · ')).toBe(false)
    expect(texts(r)).toContain(jobDayLabel(at(9, 0, 1)))
    expect(texts(r)).toContain('1 job')
    if (sameDay) {
      expect(texts(r)).toContain(jobDayLabel(soon))
      expect(texts(r)).toContain('Next, in 40 min')
    }
    // One line each, so long titles and addresses never push the row taller.
    const title = r.root.findAll((n) => String(n.type) === 'Text' && collectText(n.props.children) === 'Blocked drain, Kitchen')[0]
    expect(title.props.numberOfLines).toBe(1)
  })

  it('shows finished work newest first on Done', async () => {
    serve({
      '/jobs': {
        jobs: [
          { id: 'old', title: 'Older', status: 'COMPLETED', scheduledAt: at(9, 0, -5).toISOString() },
          { id: 'new', title: 'Newer', status: 'COMPLETED', scheduledAt: at(9, 0, -1).toISOString() },
        ],
      },
    })
    const r = await render(<JobListScreen navigation={navigation} />)
    const { SegmentedControl } = require('@tradiemate/ui-native')
    await act(async () => {
      r.root.findByType(SegmentedControl).props.onChange('done')
    })
    expect(texts(r).filter((t) => t === 'Older' || t === 'Newer')).toEqual(['Newer', 'Older'])
    expect(texts(r)).toContain('Done')
  })
})

describe('Today follows Main.dc.html', () => {
  const nextJob = {
    id: 'n1',
    title: 'Blocked drain, Kitchen',
    address: '14 Cleveland St, Paddington',
    status: 'UPCOMING',
    scheduledAt: at(23, 0).toISOString(),
    estimatedDurationMin: 60,
    customerName: 'Sarah Kowalski',
    customerPhone: '0412345678',
  }
  const serveToday = () =>
    serve({
      '/tradies/dashboard': { jobs_today: 3, pending_invoices: 2, estimated_revenue_today_cents: 124000, next_job: nextJob },
      '/jobs': {
        jobs: [
          nextJob,
          { id: 'l1', title: 'Hot water swap', address: '1 Beach Rd, Bondi NSW 2026', customerName: 'Mark T.', status: 'UPCOMING', scheduledAt: at(23, 30).toISOString() },
        ],
      },
    })

  it('uses the board labels for the dashboard figures', async () => {
    serveToday()
    const r = await render(<DashboardScreen navigation={navigation} />)
    expect(r.root.findByType(StatStrip).props.items).toEqual([
      { value: '3', label: 'Jobs' },
      { value: '2', label: 'To invoice' },
      { value: '$1,240', label: 'Expected' },
    ])
    expect(texts(r)).toContain(format(new Date(), 'EEEE d MMMM'))
    expect(texts(r)).toContain('Online')
  })

  it('lays out the next job card as the board', async () => {
    serveToday()
    const r = await render(<DashboardScreen navigation={navigation} />)
    expect(texts(r)).toContain('Next job')
    expect(texts(r)).toContain('11:00 PM')
    expect(texts(r)).toContain('14 Cleveland St, Paddington')
    // Dev build: travel time is the board sample (no API).
    expect(texts(r)).toContain('Sarah Kowalski · 18 min away · 1 hr job')
    expect(hasText(r, 'Upcoming')).toBe(false)
    expect(hasText(r, 'Confirmed')).toBe(false)

    const openURL = jest.spyOn(Linking, 'openURL').mockImplementation(() => Promise.resolve())
    await press(r, 'Navigate')
    expect(openURL).toHaveBeenCalledWith(expect.stringContaining(encodeURIComponent('14 Cleveland St, Paddington')))
    await press(r, 'Call Sarah Kowalski')
    expect(openURL).toHaveBeenCalledWith('tel:0412345678')
    expect(texts(r)).toContain('Call Sarah')
    openURL.mockRestore()
  })

  it('hides the sample travel time in release builds', async () => {
    const g = global as any
    const dev = g.__DEV__
    g.__DEV__ = false
    try {
      serveToday()
      const r = await render(<DashboardScreen navigation={navigation} />)
      expect(texts(r)).toContain('Sarah Kowalski · 1 hr job')
      expect(hasText(r, 'min away')).toBe(false)
    } finally {
      g.__DEV__ = dev
    }
  })

  it('lists later jobs with a 12 hour time, "Suburb · Customer" and no status', async () => {
    serveToday()
    const r = await render(<DashboardScreen navigation={navigation} />)
    expect(texts(r)).toContain('Later today')
    expect(texts(r)).toContain('11:30 PM')
    expect(texts(r)).toContain('Bondi · Mark T.')
  })
})

describe('Job detail copy', () => {
  it.each([
    ['UPCOMING', 'Slide to start commute'],
    ['COMMUTING', 'Slide to arrive and start job'],
    ['IN_PROGRESS', 'Slide to complete job'],
  ])('%s reads "%s"', async (status, label) => {
    serve({ '/jobs/j1': { id: 'j1', title: 'Fix tap', address: '1 Pipe St', status, scheduledAt: new Date().toISOString() } })
    mockApi.post.mockImplementation(() => body({}))
    const r = await render(<JobDetailScreen navigation={navigation} route={{ params: { jobId: 'j1' } }} />)
    expect(r.root.findByType(SlideAction).props.label).toBe(label)
  })
})

describe('New job follows NewJob.dc.html', () => {
  it('saves from the header as well as the footer', async () => {
    mockApi.post.mockImplementation((url: string) => body(url === '/maps/geocode' ? { confidence: 100 } : {}))
    const r = await render(<NewJobScreen navigation={navigation} />)
    expect(texts(r)).toContain('New job')
    for (const label of ['Customer', 'Phone', 'Job', 'Address', 'When', 'Est. duration']) {
      expect(texts(r)).toContain(label)
    }
    expect(hasText(r, 'Add photo')).toBe(false)
    const values: Record<string, string> = { Customer: 'Sam', Phone: '0412345678', Job: 'Leak', Address: '1 Pipe St' }
    for (const [label, value] of Object.entries(values)) {
      const [field] = r.root.findAll((n) => n.props.label === label && typeof n.props.onChangeText === 'function')
      await act(async () => {
        field.props.onChangeText(value)
      })
    }
    await press(r, 'Save')
    expect(mockApi.post).toHaveBeenCalledWith('/jobs', expect.objectContaining({ title: 'Leak', customerName: 'Sam' }))
  })
})

describe('Inbox actions and links (Notifications.dc.html)', () => {
  const now = new Date().toISOString()
  const items = [
    { id: 'call', type: 'CALL_JOB_CREATED', title: 'New job from a call', body: 'Leaking tap', isRead: false, createdAt: now, data: { jobId: 'j9', callLogId: 'c1' } },
    { id: 'doc', type: 'DOC_EXPIRING', title: 'Document expiring soon', body: 'Renew it', isRead: false, createdAt: now, data: { documentId: 'd1', docType: 'WHITE_CARD' } },
    { id: 'pay', type: 'PAYMENT_RECEIVED', title: 'Payment received', body: '$308.00 paid', isRead: false, createdAt: now, data: { invoiceId: 'i1' } },
  ]

  it('works out where a notification leads', () => {
    expect(notificationTarget(items[0])).toEqual({ kind: 'job', jobId: 'j9' })
    expect(notificationTarget(items[1])).toEqual({ kind: 'documents' })
    expect(notificationTarget(items[2])).toBeNull()
    expect(notificationTarget({ type: 'CALL_JOB_CREATED', data: null })).toBeNull()
  })

  it('accepts a call job through the job status API', async () => {
    serve({ '/notifications': { notifications: items } })
    mockApi.patch.mockImplementation(() => body({}))
    const r = await render(<NotificationsScreen navigation={navigation} />)
    await press(r, 'Accept job')
    expect(mockApi.patch).toHaveBeenCalledWith('/jobs/j9/status', { status: 'UPCOMING' })
    expect(mockApi.patch).toHaveBeenCalledWith('/notifications/call/read')
    expect(texts(r)).toContain('Accepted')
    expect(pressable(r, 'Accept job')).toBeUndefined()
  })

  it('does not claim success when accepting fails', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {})
    serve({ '/notifications': { notifications: items } })
    mockApi.patch.mockImplementation((url: string) =>
      url.startsWith('/jobs/') ? Promise.reject(Object.assign(new Error('nope'), { code: 'INVALID_JOB_TRANSITION' })) : body({}),
    )
    const r = await render(<NotificationsScreen navigation={navigation} />)
    await press(r, 'Accept job')
    expect(alert).toHaveBeenCalledWith('Could not accept job', expect.stringContaining('no longer waiting'))
    expect(texts(r)).not.toContain('Accepted')
    alert.mockRestore()
  })

  it('opens the job and the documents from their actions', async () => {
    serve({ '/notifications': { notifications: items } })
    mockApi.patch.mockImplementation(() => body({}))
    const r = await render(<NotificationsScreen navigation={navigation} />)
    await press(r, 'View details')
    expect(navigation.navigate).toHaveBeenCalledWith('Jobs', { screen: 'JobDetail', initial: false, params: { jobId: 'j9' } })
    await press(r, 'Renew now')
    expect(navigation.navigate).toHaveBeenCalledWith('Profile', { screen: 'Documents', initial: false })
  })

  it('marks a plain row read without going anywhere', async () => {
    serve({ '/notifications': { notifications: items } })
    mockApi.patch.mockImplementation(() => body({}))
    const r = await render(<NotificationsScreen navigation={navigation} />)
    const row = r.root.findAll(
      (n) => typeof n.props.onPress === 'function' && String(n.props.accessibilityLabel).includes('Payment received'),
    )[0]
    await act(async () => {
      await row.props.onPress()
    })
    expect(mockApi.patch).toHaveBeenCalledWith('/notifications/pay/read')
    expect(navigation.navigate).not.toHaveBeenCalled()
  })

  it('opens the job when a job row is tapped', async () => {
    serve({
      '/notifications': {
        notifications: [{ id: 'as', type: 'JOB_ASSIGNED', title: 'New job assigned', body: 'Hot water', isRead: true, createdAt: now, data: { jobId: 'j3' } }],
      },
    })
    const r = await render(<NotificationsScreen navigation={navigation} />, 'dark')
    // Assigned jobs are already confirmed: no Accept, only View details.
    expect(pressable(r, 'Accept job')).toBeUndefined()
    await press(r, 'View details')
    expect(navigation.navigate).toHaveBeenCalledWith('Jobs', { screen: 'JobDetail', initial: false, params: { jobId: 'j3' } })
  })
})
