// ADR-0049 — app design parity fixes.
import React from 'react'
import { Alert, Image, Linking, ScrollView } from 'react-native'
import ReactTestRenderer, { act } from 'react-test-renderer'
import { SlideAction, ThemeProvider } from '@tradiemate/ui-native'
import api from '../../src/services/apiService'
import { SettingsScreen } from '../../src/screens/settings/SettingsScreen'
import { DashboardScreen } from '../../src/screens/dashboard/DashboardScreen'
import { InvoiceListScreen } from '../../src/screens/invoices/InvoiceListScreen'
import { InvoiceDetailScreen } from '../../src/screens/invoices/InvoiceDetailScreen'
import { EarningsScreen } from '../../src/screens/earnings/EarningsScreen'
import { NewJobScreen } from '../../src/screens/jobs/NewJobScreen'
import { QuickJobScreen } from '../../src/screens/jobs/QuickJobScreen'
import { formatWhen, nextHalfHour } from '../../src/utils/when'
import { LanguageScreen } from '../../src/screens/settings/LanguageScreen'
import { SyncHealthScreen } from '../../src/screens/settings/SyncHealthScreen'
import { getCurrentPosition } from '../../src/services/location'
import { TradieMapView } from '../../src/components/maps/TradieMapView'
import { SignatureScreen } from '../../src/screens/invoices/SignatureScreen'
import { JobDetailScreen } from '../../src/screens/jobs/JobDetailScreen'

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
jest.mock('../../src/hooks/useEntitlements', () => ({ useEntitlements: () => ({ isLimitReached: () => false }) }))
jest.mock('../../src/services/location', () => ({
  startTracking: jest.fn(),
  stopTracking: jest.fn(),
  getCurrentPosition: jest.fn(() => Promise.resolve({ latitude: -27.5, longitude: 153.0 })),
}))
jest.mock('../../src/components/maps/TradieMapView', () => ({ TradieMapView: () => null }))
jest.mock('../../src/offline/repositories/invoiceRepository', () => ({ saveOfflineSignature: jest.fn() }))
jest.mock('../../src/store/auth.store', () => ({ useAuthStore: () => ({ firstName: 'Dave' }) }))
jest.mock('../../src/services/analytics', () => ({ trackEvent: jest.fn() }))

const mockApi = api as unknown as { get: jest.Mock; post: jest.Mock }
const body = (data: unknown) => Promise.resolve({ success: true, data })

function serve(routes: Record<string, unknown>) {
  const all: Record<string, unknown> = { '/jobs': { jobs: [] }, '/invoices': { invoices: [] }, ...routes }
  mockApi.get.mockImplementation((url: string) => {
    const key = url.split('?')[0]
    return body(key in all ? all[key] : {})
  })
}

const navigation = {
  navigate: jest.fn(),
  goBack: jest.fn(),
  addListener: jest.fn((_event: string, _callback: () => void) => () => {}),
}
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
  mockQueue.length = 0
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

/** The first pressable whose spoken name or visible text matches. */
const pressable = (r: Renderer, name: string) =>
  r.root.findAll(
    (n) =>
      typeof n.props.onPress === 'function' &&
      (n.props.accessibilityLabel === name || n.props.label === name || n.props.title === name),
  )[0]

const press = async (r: Renderer, name: string) => {
  const target = pressable(r, name)
  expect(target).toBeDefined()
  await act(async () => {
    await target.props.onPress()
  })
}

describe('Settings shows only what is true', () => {
  it('has no invented payout account or switches that do nothing', async () => {
    const r = await render(<SettingsScreen navigation={navigation as any} route={{} as any} />)
    for (const fake of ['CommBank', 'Tap to Pay', 'Add GST', 'New jobs', 'Dark mode', 'Wi-Fi only']) {
      expect(hasText(r, fake)).toBe(false)
    }
    await press(r, 'Payout account')
    expect(navigation.navigate).toHaveBeenCalledWith('PayoutSetup')
  })

  it.each([
    [false, 'Not connected'],
    [true, 'Connected'],
  ])('reads the Xero status from the API (connected: %s)', async (isConnected, label) => {
    serve({ '/integrations/xero/status': { isConnected } })
    const r = await render(<SettingsScreen navigation={navigation as any} route={{} as any} />)
    expect(texts(r)).toContain(label)
    await press(r, 'Xero')
    expect(navigation.navigate).toHaveBeenCalledWith('Integrations')
  })

  it('claims no Xero status when it cannot be read', async () => {
    mockApi.get.mockImplementation(() => Promise.reject(new Error('offline')))
    const r = await render(<SettingsScreen navigation={navigation as any} route={{} as any} />)
    expect(texts(r)).not.toContain('Connected')
    expect(texts(r)).not.toContain('Not connected')
  })

  it('opens Sync Health from Offline sync', async () => {
    const r = await render(<SettingsScreen navigation={navigation as any} route={{} as any} />)
    await press(r, 'Offline sync')
    expect(navigation.navigate).toHaveBeenCalledWith('SyncHealth')
  })
})

describe('Today has one create button', () => {
  it('drops the four floating buttons', async () => {
    const r = await render(<DashboardScreen navigation={navigation} />)
    for (const gone of ['Scan Invoice', 'Offline Mode', 'New job', 'Quick job']) {
      expect(hasText(r, gone)).toBe(false)
    }
    expect(pressable(r, 'Create job')).toBeDefined()
  })

  it.each([
    ['Quick job', 'QuickJob'],
    ['New job', 'NewJob'],
  ])('offers "%s" from the sheet and closes it', async (label, screen) => {
    const r = await render(<DashboardScreen navigation={navigation} />)
    await press(r, 'Create job')
    await press(r, label)
    expect(navigation.navigate).toHaveBeenCalledWith('Jobs', { screen, initial: false })
    expect(hasText(r, label)).toBe(false)
  })

  it('closes the sheet on Cancel and tells screen readers it was open', async () => {
    const r = await render(<DashboardScreen navigation={navigation} />)
    expect(pressable(r, 'Create job').props.expanded).toBe(false)
    await press(r, 'Create job')
    expect(pressable(r, 'Create job').props.expanded).toBe(true)
    await press(r, 'Cancel')
    expect(pressable(r, 'Create job').props.expanded).toBe(false)
    expect(navigation.navigate).not.toHaveBeenCalled()
  })
})

const invoice = (over: Record<string, unknown> = {}) => ({
  id: 'i1',
  invoiceNumber: 'INV-0002',
  status: 'OVERDUE',
  subtotalCents: 30900,
  gstCents: 3090,
  totalCents: 33990,
  jobId: null,
  createdAt: '2026-11-09T01:00:00.000Z',
  dueAt: '2026-11-23T01:00:00.000Z',
  paidAt: null,
  ...over,
})

describe('invoice detail', () => {
  const open = (over: Record<string, unknown> = {}) =>
    render(<InvoiceDetailScreen navigation={navigation} route={{ params: { invoice: invoice(over) } }} />)

  it.each([null, 'j1'])('opens from the list for an invoice with job %s', async (jobId) => {
    serve({ '/invoices': { invoices: [invoice({ jobId })] } })
    const r = await render(<InvoiceListScreen navigation={navigation} />)
    await press(r, 'INV-0002')
    expect(navigation.navigate).toHaveBeenCalledWith('InvoiceDetail', { invoice: invoice({ jobId }) })
  })

  it('shows the amounts, status and dates', async () => {
    const r = await open()
    for (const shown of ['INV-0002', 'Overdue', '$309.00', '$30.90', '$339.90', '9 Nov 2026', '23 Nov 2026']) {
      expect(hasText(r, shown)).toBe(true)
    }
    await press(r, 'Back')
    expect(navigation.goBack).toHaveBeenCalled()
  })

  it.each(['DRAFT', 'SENT', 'OVERDUE'])('takes payment for a %s invoice', async (status) => {
    const r = await open({ status })
    await press(r, 'Collect payment')
    expect(navigation.navigate).toHaveBeenCalledWith('Payment', { invoiceId: 'i1', amountCents: 33990 })
  })

  it.each(['PAID', 'VOID'])('does not take payment for a %s invoice', async (status) => {
    const r = await open({ status })
    expect(pressable(r, 'Collect payment')).toBeUndefined()
  })

  it('does not offer to take cash twice while one is queued offline', async () => {
    mockQueue.push({ action: 'RECORD_CASH_PAYMENT', payload: { invoiceId: 'i1' } })
    const r = await open()
    expect(pressable(r, 'Collect payment')).toBeUndefined()
    expect(hasText(r, 'Cash payment queued')).toBe(true)
  })

  it('re-reads the status when it comes back into view', async () => {
    serve({ '/invoices': { invoices: [invoice({ status: 'PAID', paidAt: '2026-12-09T01:00:00.000Z' })] } })
    const r = await open()
    const [event, onFocus] = navigation.addListener.mock.calls[0]
    expect(event).toBe('focus')
    await act(async () => {
      onFocus()
    })
    expect(texts(r)).toContain('Paid')
    expect(pressable(r, 'Collect payment')).toBeUndefined()
  })

  it('opens the PDF', async () => {
    const openURL = jest.spyOn(Linking, 'openURL').mockImplementation(() => Promise.resolve())
    serve({ '/invoices/i1/pdf': { pdfUrl: 'https://files.example/inv.pdf' } })
    const r = await open()
    await press(r, 'View PDF')
    expect(openURL).toHaveBeenCalledWith('https://files.example/inv.pdf')
    openURL.mockRestore()
  })

  it('does not try to open a link a phone cannot reach', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {})
    const openURL = jest.spyOn(Linking, 'openURL').mockImplementation(() => Promise.resolve())
    serve({ '/invoices/i1/pdf': { pdfUrl: 'file:///docs/invoices/i1.pdf' } })
    const r = await open()
    await press(r, 'View PDF')
    expect(openURL).not.toHaveBeenCalled()
    expect(alert).toHaveBeenCalledWith('Could not open the PDF', 'The PDF is not available yet.')
    alert.mockRestore()
    openURL.mockRestore()
  })

  it('says so when the PDF cannot be made, and stays on the screen', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {})
    mockApi.get.mockImplementation(() => Promise.reject(new Error('Storage unavailable')))
    const r = await open()
    await press(r, 'View PDF')
    expect(alert).toHaveBeenCalledWith('Could not open the PDF', 'Storage unavailable')
    expect(hasText(r, 'INV-0002')).toBe(true)
    alert.mockRestore()
  })
})

describe('totals that were leaving money out', () => {
  it('counts overdue invoices as pending', async () => {
    serve({
      '/invoices': {
        invoices: [invoice({ id: 'a', status: 'SENT', totalCents: 100 }), invoice({ id: 'b', status: 'OVERDUE', totalCents: 200 })],
      },
    })
    const r = await render(<InvoiceListScreen navigation={navigation} />)
    expect(hasText(r, '$3.00')).toBe(true)
  })

  it('draws every day of the month in the earnings chart', async () => {
    const chartData = Array.from({ length: 31 }, (_, i) => ({ label: String(i + 1), amount: i === 20 ? 5000 : 0 }))
    serve({ '/earnings/stats': { period: 'month', totalEarned: 5000, jobsCount: 1, avgJobValue: 5000, pendingPayout: 0, chartData } })
    const r = await render(<EarningsScreen navigation={navigation} />)
    const spoken = r.root
      .findAll((n) => String(n.type) === 'View' && /^\d+, \$/.test(n.props.accessibilityLabel ?? ''))
      .map((n) => n.props.accessibilityLabel)
    expect(spoken).toHaveLength(31)
    expect(spoken[20]).toBe('21, $50.00')
  })
})

describe('job time is picked, not typed', () => {
  const at = (iso: string) => new Date(iso)

  it('defaults to the next half hour', () => {
    expect(nextHalfHour(at('2026-12-09T08:01:20'))).toEqual(at('2026-12-09T08:30:00'))
    expect(nextHalfHour(at('2026-12-09T08:30:00'))).toEqual(at('2026-12-09T09:00:00'))
    expect(nextHalfHour(at('2026-12-09T23:45:00'))).toEqual(at('2026-12-10T00:00:00'))
  })

  it('reads like speech', () => {
    const now = at('2026-12-09T07:00:00')
    expect(formatWhen(at('2026-12-09T08:00:00'), now)).toBe('Today, 8:00 AM')
    expect(formatWhen(at('2026-12-10T14:30:00'), now)).toBe('Tomorrow, 2:30 PM')
    expect(formatWhen(at('2026-12-17T09:00:00'), now)).toBe('Thu 17 Dec, 9:00 AM')
  })

  const fill = async (r: Renderer, values: Record<string, string>) => {
    for (const [label, value] of Object.entries(values)) {
      const [field] = r.root.findAll((n) => n.props.label === label && typeof n.props.onChangeText === 'function')
      // Screens name their fields differently (New job follows NewJob.dc.html, ADR-0057).
      if (!field) continue
      await act(async () => {
        field.props.onChangeText(value)
      })
    }
  }

  it.each([
    ['New job', NewJobScreen, 'Save job', { Job: 'Leak', Customer: 'Sam', Phone: '0412345678', Address: '1 Pipe St' }],
    ['Quick job', QuickJobScreen, 'Add Quick Job', {}],
  ])('%s sends the picked time as ISO 8601', async (_name, Screen: React.ComponentType<any>, save, extra) => {
    mockApi.post.mockImplementation((url: string) => body(url === '/maps/geocode' ? { confidence: 100 } : {}))
    const r = await render(<Screen navigation={navigation} />)
    expect(hasText(r, 'Scheduled Date / Time')).toBe(false)
    await fill(r, { ...extra, 'Customer Name': 'Sam', 'Customer Phone': '0412345678', 'Street Address': '1 Pipe St' })

    const [row] = r.root.findAll(
      (n) => typeof n.props.onPress === 'function' && String(n.props.accessibilityLabel).startsWith('When, '),
    )
    await act(async () => {
      row.props.onPress()
    })
    const picked = at('2026-12-17T09:00:00')
    await act(async () => {
      r.root.findByType('DateTimePicker' as any).props.onValueChange({}, picked)
    })
    expect(hasText(r, '9:00 AM')).toBe(true)

    await press(r, save)
    expect(mockApi.post).toHaveBeenCalledWith('/jobs', expect.objectContaining({ scheduledAt: picked.toISOString() }))
  })
})

describe('without the tab bar every sub screen needs its own way back', () => {
  const back = async (r: Renderer) => {
    await press(r, 'Back')
    expect(navigation.goBack).toHaveBeenCalled()
  }

  it.each([
    ['Language', LanguageScreen],
    ['Sync Health', SyncHealthScreen],
    ['Signature', SignatureScreen],
  ])('%s uses the standard header', async (_name, Screen: React.ComponentType<any>) => {
    const r = await render(<Screen navigation={navigation} route={{ params: { invoiceId: 'i1', amountCents: 100 } }} />)
    await back(r)
  })

  it('Job detail while loading', async () => {
    mockApi.get.mockImplementation(() => new Promise(() => {}))
    await back(await render(<JobDetailScreen navigation={navigation} route={{ params: { jobId: 'j1' } }} />))
  })

  it('Job detail when the job cannot be loaded', async () => {
    mockApi.get.mockImplementation(() => Promise.reject(new Error('nope')))
    const r = await render(<JobDetailScreen navigation={navigation} route={{ params: { jobId: 'j1' } }} />)
    expect(hasText(r, 'Unable to load job details.')).toBe(true)
    await back(r)
  })
})

describe('job detail follows the board', () => {
  const eightToday = () => {
    const d = new Date()
    d.setHours(8, 0, 0, 0)
    return d.toISOString()
  }
  const open = (over: Record<string, unknown> = {}) => {
    serve({
      '/jobs/j1': {
        id: 'j1',
        title: 'Blocked drain, Kitchen',
        address: '14 Cleveland St',
        customerName: 'Sarah K.',
        customerPhone: '0412345678',
        status: 'UPCOMING',
        scheduledAt: eightToday(),
        estimatedDurationMin: 90,
        photos: [],
        ...over,
      },
    })
    return render(<JobDetailScreen navigation={navigation} route={{ params: { jobId: 'j1' } }} />)
  }
  const insideScroll = (r: Renderer, match: (n: any) => boolean) => r.root.findByType(ScrollView).findAll(match)

  it('leads with status, time, title, address and customer', async () => {
    const r = await open()
    for (const shown of ['Confirmed', '· Today 8:00 AM · 1 hr 30 min', 'Blocked drain, Kitchen', '14 Cleveland St', 'Sarah K.']) {
      expect(hasText(r, shown)).toBe(true)
    }
    expect(texts(r)).toContain('Job')
  })

  it.each([
    ['Call', 'tel:0412345678'],
    ['Message', 'sms:0412345678'],
  ])('%s reaches the customer', async (label, url) => {
    const openURL = jest.spyOn(Linking, 'openURL').mockImplementation(() => Promise.resolve())
    const r = await open()
    await press(r, label)
    expect(openURL).toHaveBeenCalledWith(url)
    openURL.mockRestore()
  })

  it('has no Add Photo button that does nothing', async () => {
    const r = await open()
    expect(hasText(r, 'Add Photo')).toBe(false)
    expect(hasText(r, 'Photos')).toBe(false)
  })

  it('still shows photos the job already has', async () => {
    const r = await open({ photos: ['https://files.example/a.jpg'] })
    const [photo] = r.root.findAllByType(Image)
    expect(photo.props.source).toEqual({ uri: 'https://files.example/a.jpg' })
    expect(photo.props.accessibilityLabel).toBe('Job photo 1 of 1')
  })

  it('pins the slide action below the scrolling content', async () => {
    const r = await open()
    expect(r.root.findAllByType(SlideAction)).toHaveLength(1)
    expect(insideScroll(r, (n) => n.type === SlideAction)).toHaveLength(0)
  })

  it('pins Generate invoice for a completed job', async () => {
    const r = await open({ status: 'COMPLETED' })
    expect(insideScroll(r, (n) => n.props.label === 'Generate invoice')).toHaveLength(0)
    await press(r, 'Generate invoice')
    expect(navigation.navigate).toHaveBeenCalledWith('Invoice', { jobId: 'j1' })
  })

  it('offers no action for a cancelled job', async () => {
    const r = await open({ status: 'CANCELLED' })
    expect(r.root.findAllByType(SlideAction)).toHaveLength(0)
    expect(pressable(r, 'Generate invoice')).toBeUndefined()
  })
})

describe('Later Today only lists what is still to do today', () => {
  const at = (days: number, hour: number) => {
    const d = new Date()
    d.setDate(d.getDate() + days)
    d.setHours(hour, 0, 0, 0)
    return d.toISOString()
  }
  const job = (id: string, title: string, scheduledAt: string, status = 'UPCOMING') => ({
    id, title, scheduledAt, status, address: '1 Pipe St', customerName: 'Sam',
  })

  it('leaves out other days, finished jobs and the next job itself', async () => {
    serve({
      '/tradies/dashboard': {
        jobs_today: 3, pending_invoices: 0, estimated_revenue_today_cents: 0,
        next_job: job('n', 'Next one', at(0, 9)),
      },
      '/jobs': {
        jobs: [
          job('n', 'Next one', at(0, 9)),
          job('a', 'Later this afternoon', at(0, 15)),
          job('b', 'Booked for tomorrow', at(1, 9)),
          job('c', 'Done last week', at(-7, 9), 'COMPLETED'),
          job('d', 'Invoiced this morning', at(0, 7), 'INVOICED'),
          job('e', 'Cancelled today', at(0, 11), 'CANCELLED'),
          job('f', 'Finished today', at(0, 8), 'COMPLETED'),
          job('g', 'Underway now', at(0, 8), 'IN_PROGRESS'),
        ],
      },
    })
    const r = await render(<DashboardScreen navigation={navigation} />)
    const shown = ['Next one', 'Later this afternoon', 'Underway now', 'Booked for tomorrow', 'Done last week', 'Invoiced this morning', 'Cancelled today', 'Finished today']
      .filter((title) => hasText(r, title))
    expect(shown).toEqual(['Next one', 'Later this afternoon', 'Underway now'])
  })

  it('says so when nothing else is left today', async () => {
    serve({
      '/tradies/dashboard': { jobs_today: 0, pending_invoices: 0, estimated_revenue_today_cents: 0, next_job: null },
      '/jobs': { jobs: [job('b', 'Booked for tomorrow', at(1, 9))] },
    })
    const r = await render(<DashboardScreen navigation={navigation} />)
    expect(hasText(r, 'Booked for tomorrow')).toBe(false)
    expect(hasText(r, 'No other jobs scheduled for today')).toBe(true)
  })
})

describe('commute time only comes from real places', () => {
  const route = { polyline: 'abc', durationSeconds: 660 }
  const open = async (over: Record<string, unknown> = {}) => {
    serve({
      '/jobs/j1': {
        id: 'j1', title: 'Fix tap', address: '1 Pipe St', customerName: 'Sam', status: 'UPCOMING',
        scheduledAt: new Date().toISOString(), lat: '-27.4698', lng: '153.0251', ...over,
      },
    })
    mockApi.post.mockImplementation((url: string) => (url === '/maps/route' ? body(route) : body({})))
    const r = await render(<JobDetailScreen navigation={navigation} route={{ params: { jobId: 'j1' } }} />)
    return { r, map: () => r.root.findByType(TradieMapView).props }
  }
  const routeCalls = () => mockApi.post.mock.calls.filter(([url]) => url === '/maps/route')

  it('works out the route from the phone to the job', async () => {
    const { map } = await open()
    expect(routeCalls()).toHaveLength(1)
    expect(routeCalls()[0][1]).toEqual({
      origin: { latitude: -27.5, longitude: 153.0 },
      destination: { latitude: -27.4698, longitude: 153.0251 },
    })
    expect(map().etaMins).toBe(11)
    expect(map().etaStatus).toBe('LIVE')
  })

  it('shows no commute time when the phone cannot say where it is', async () => {
    ;(getCurrentPosition as jest.Mock).mockImplementationOnce(() => Promise.reject(new Error('denied')))
    const { map } = await open()
    expect(map().tradieCoords).toBeNull()
    expect(routeCalls()).toHaveLength(0)
    expect(map().etaMins).toBeNull()
    expect(map().etaStatus).toBe('STALE')
  })

  it('treats the 0,0 the server saves for an address it could not find as no location', async () => {
    const { map } = await open({ lat: '0', lng: '0' })
    expect(map().destinationCoords).toBeNull()
    expect(routeCalls()).toHaveLength(0)
    expect(map().etaMins).toBeNull()
  })

  it('shows no pin and no commute time for a job without a location', async () => {
    const { map } = await open({ lat: null, lng: null })
    expect(map().destinationCoords).toBeNull()
    expect(routeCalls()).toHaveLength(0)
    expect(map().etaMins).toBeNull()
  })
})
