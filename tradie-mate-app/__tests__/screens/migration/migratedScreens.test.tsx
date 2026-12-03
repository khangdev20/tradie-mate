import React from 'react'
import ReactTestRenderer, { act } from 'react-test-renderer'
import { ThemeProvider } from '@tradiemate/ui-native'
import { DashboardScreen } from '../../../src/screens/dashboard/DashboardScreen'
import { JobListScreen } from '../../../src/screens/jobs/JobListScreen'
import { JobDetailScreen } from '../../../src/screens/jobs/JobDetailScreen'
import { NewJobScreen } from '../../../src/screens/jobs/NewJobScreen'
import { InvoiceListScreen } from '../../../src/screens/invoices/InvoiceListScreen'
import { InvoiceScreen } from '../../../src/screens/invoices/InvoiceScreen'
import { DocumentUploadScreen } from '../../../src/screens/onboarding/DocumentUploadScreen'

type Renderer = ReactTestRenderer.ReactTestRenderer

jest.mock('../../../src/services/apiService', () => ({
  __esModule: true,
  default: {
    get: jest.fn((url: string) => {
      if (url === '/tradies/dashboard') {
        return Promise.resolve({
          success: true,
          data: {
            jobs_today: 2,
            pending_invoices: 1,
            estimated_revenue_today_cents: 30800,
            next_job: {
              id: 'j1',
              title: 'Fix leaking tap',
              address: '45 Bunnings Rd',
              status: 'PENDING',
              scheduledAt: new Date().toISOString(),
              customerPhone: '0412345678',
              customerName: 'Sarah Wilson',
            },
          },
        })
      }
      if (url === '/jobs') {
        return Promise.resolve({ success: true, data: { jobs: [] } })
      }
      if (url.startsWith('/jobs/')) {
        return Promise.resolve({
          success: true,
          data: {
            id: 'j1',
            title: 'Fix leaking tap',
            address: '45 Bunnings Rd',
            status: 'PENDING',
            scheduledAt: new Date().toISOString(),
            customerName: 'Sarah Wilson',
            customerPhone: '0412345678',
            notes: '',
            lat: '-27.4698',
            lng: '153.0251',
          },
        })
      }
      if (url === '/invoices') {
        return Promise.resolve({ success: true, data: { invoices: [] } })
      }
      if (url === '/notifications') {
        return Promise.resolve({ success: true, data: { notifications: [] } })
      }
      return Promise.resolve({ success: true, data: {} })
    }),
    post: jest.fn(() => Promise.resolve({ success: true, data: {} })),
    patch: jest.fn(() => Promise.resolve({ success: true, data: {} })),
  },
}))

const mockStableQueue: any[] = []
jest.mock('../../../src/hooks/useOfflineQueue', () => ({
  useOfflineQueue: () => ({ queue: mockStableQueue, addToQueue: jest.fn() }),
}))

jest.mock('../../../src/hooks/useNetworkState', () => ({
  useNetworkState: () => ({ status: 'online', isConnected: true }),
}))

jest.mock('../../../src/hooks/useEntitlements', () => ({
  useEntitlements: () => ({ isLimitReached: () => false }),
}))

jest.mock('../../../src/store/auth.store', () => ({
  useAuthStore: () => ({
    firstName: 'Dave',
    uploadedDocuments: [],
    requiredDocuments: ['TRADE_LICENCE', 'PUBLIC_LIABILITY'],
    uploadOnboardingDocument: jest.fn(),
    fetchOnboardingStatus: jest.fn(),
    logout: jest.fn(),
    isLoading: false,
  }),
}))

jest.mock('../../../src/services/location', () => ({
  startTracking: jest.fn(() => Promise.resolve()),
  stopTracking: jest.fn(() => Promise.resolve()),
  getCurrentPosition: jest.fn(() => Promise.resolve({ latitude: -27.4698, longitude: 153.0251 })),
}))

jest.mock('../../../src/services/analytics', () => ({ trackEvent: jest.fn() }))

jest.mock('../../../src/components/maps/TradieMapView', () => ({
  TradieMapView: () => null,
}))

jest.mock('../../../src/offline/repositories/jobRepository', () => ({
  saveLocalJobs: jest.fn(() => Promise.resolve()),
  getLocalJobs: jest.fn(() => Promise.resolve([])),
}))

jest.mock('../../../src/offline/repositories/invoiceRepository', () => ({
  saveOfflineInvoice: jest.fn(() => Promise.resolve({ localId: 'l1', totalCents: 1000 })),
}))

const navigation = { navigate: jest.fn(), goBack: jest.fn() }

const live: Renderer[] = []

async function render(node: React.ReactElement): Promise<Renderer> {
  let r: Renderer
  await act(async () => {
    r = ReactTestRenderer.create(node)
  })
  live.push(r!)
  return r!
}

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

const hasText = (r: Renderer, text: string) =>
  r.root.findAll((n) => String(n.type) === 'Text').some((n) => collectText(n.props.children).includes(text))

const schemes = ['light', 'dark'] as const

describe('migrated screens render in light and dark', () => {
  for (const scheme of schemes) {
    describe(scheme, () => {
      it('Dashboard', async () => {
        const r = await render(
          <ThemeProvider scheme={scheme}><DashboardScreen navigation={navigation} /></ThemeProvider>,
        )
        expect(hasText(r, 'Next Up')).toBe(true)
        expect(hasText(r, 'Later Today')).toBe(true)
      })

      it('JobList', async () => {
        const r = await render(
          <ThemeProvider scheme={scheme}><JobListScreen navigation={navigation} /></ThemeProvider>,
        )
        expect(hasText(r, 'My Jobs')).toBe(true)
        expect(hasText(r, 'No jobs found')).toBe(true)
      })

      it('JobDetail', async () => {
        const r = await render(
          <ThemeProvider scheme={scheme}>
            <JobDetailScreen route={{ params: { jobId: 'j1' } }} navigation={navigation} />
          </ThemeProvider>,
        )
        expect(hasText(r, 'Job Details')).toBe(true)
        expect(hasText(r, 'Call Client')).toBe(true)
      })

      it('NewJob', async () => {
        const r = await render(
          <ThemeProvider scheme={scheme}><NewJobScreen navigation={navigation} /></ThemeProvider>,
        )
        expect(hasText(r, 'New Job')).toBe(true)
        expect(hasText(r, 'Schedule Job')).toBe(true)
      })

      it('InvoiceList', async () => {
        const r = await render(
          <ThemeProvider scheme={scheme}><InvoiceListScreen navigation={navigation} /></ThemeProvider>,
        )
        expect(hasText(r, 'Invoices')).toBe(true)
        expect(hasText(r, 'Collected')).toBe(true)
      })

      it('Invoice builder', async () => {
        const r = await render(
          <ThemeProvider scheme={scheme}><InvoiceScreen route={{ params: {} }} navigation={navigation} /></ThemeProvider>,
        )
        expect(hasText(r, 'Invoice Builder')).toBe(true)
        expect(hasText(r, 'Generate Invoice')).toBe(true)
      })

      it('DocumentUpload', async () => {
        const r = await render(
          <ThemeProvider scheme={scheme}><DocumentUploadScreen /></ThemeProvider>,
        )
        expect(hasText(r, 'Document Verification')).toBe(true)
        expect(hasText(r, 'Scan Document')).toBe(true)
      })
    })
  }
})