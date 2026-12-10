import React from 'react'
import { Alert } from 'react-native'
import ReactTestRenderer, { act } from 'react-test-renderer'
import { ThemeProvider } from '@tradiemate/ui-native'
import api from '../../src/services/apiService'
import { NotificationsScreen } from '../../src/screens/notifications/NotificationsScreen'
import { SignatureScreen } from '../../src/screens/invoices/SignatureScreen'
import { saveOfflineSignature } from '../../src/offline/repositories/invoiceRepository'

type Renderer = ReactTestRenderer.ReactTestRenderer

let mockConnected = true
const mockAddToQueue = jest.fn(() => true)

jest.mock('../../src/services/apiService', () => ({
  __esModule: true,
  default: { get: jest.fn(), post: jest.fn(), patch: jest.fn(), put: jest.fn(), delete: jest.fn() },
}))
jest.mock('../../src/hooks/useNetworkState', () => ({
  useNetworkState: () => ({ status: mockConnected ? 'online' : 'offline', isConnected: mockConnected }),
}))
jest.mock('../../src/hooks/useOfflineQueue', () => ({
  useOfflineQueue: () => ({ queue: [], addToQueue: mockAddToQueue }),
}))
jest.mock('../../src/offline/repositories/invoiceRepository', () => ({
  saveOfflineSignature: jest.fn(() => Promise.resolve()),
}))

const mockApi = api as unknown as { get: jest.Mock; patch: jest.Mock }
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
    (n) =>
      typeof n.props.onPress === 'function' &&
      (n.props.accessibilityLabel === name || n.props.label === name || n.props.title === name),
  )[0]

beforeEach(() => {
  jest.clearAllMocks()
  mockConnected = true
  mockAddToQueue.mockReturnValue(true)
})

afterEach(async () => {
  await act(async () => {
    live.forEach((r) => r.unmount())
  })
  live.length = 0
})

describe('NotificationsScreen (ADR-0051 Slice 3)', () => {
  const nowIso = new Date().toISOString()
  const threeDaysAgoIso = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString()

  it('renders Inbox header, Today/Earlier sections, and marks items read in Light and Dark', async () => {
    mockApi.get.mockResolvedValue({
      success: true,
      data: {
        notifications: [
          {
            id: 'n1',
            type: 'JOB_ASSIGNED',
            title: 'New job assigned',
            body: 'Hot water service, Milton',
            isRead: false,
            createdAt: nowIso,
          },
          {
            id: 'n2',
            type: 'NEW_REVIEW',
            title: 'New 5-star review',
            body: 'Jake M. · Hot water system',
            isRead: true,
            createdAt: threeDaysAgoIso,
          },
        ],
      },
    })
    mockApi.patch.mockResolvedValue({ success: true, data: {} })

    const r = await render(<NotificationsScreen navigation={navigation} />, 'light')
    expect(hasText(r, 'Inbox')).toBe(true)
    expect(hasText(r, 'Today')).toBe(true)
    expect(hasText(r, 'Earlier')).toBe(true)
    expect(hasText(r, 'New job assigned')).toBe(true)
    expect(hasText(r, 'New 5-star review')).toBe(true)

    const markAll = pressable(r, 'Mark all read')
    expect(markAll).toBeDefined()
    await act(async () => {
      await markAll.props.onPress()
    })
    expect(mockApi.patch).toHaveBeenCalledWith('/notifications/read-all')

    const dark = await render(<NotificationsScreen navigation={navigation} />, 'dark')
    expect(hasText(dark, 'Inbox')).toBe(true)
    expect(hasText(dark, 'Today')).toBe(true)
  })

  it('marks a single unread notification read on press', async () => {
    mockApi.get.mockResolvedValue({
      success: true,
      data: {
        notifications: [
          {
            id: 'n1',
            type: 'PAYMENT_RECEIVED',
            title: 'Payment received',
            body: '$308.00',
            isRead: false,
            createdAt: nowIso,
          },
        ],
      },
    })
    mockApi.patch.mockResolvedValue({ success: true, data: {} })

    const r = await render(<NotificationsScreen navigation={navigation} />)
    const row = r.root.findAll(
      (n) =>
        typeof n.props.onPress === 'function' &&
        typeof n.props.accessibilityLabel === 'string' &&
        n.props.accessibilityLabel.includes('Payment received'),
    )[0]
    expect(row).toBeDefined()
    await act(async () => {
      await row.props.onPress()
    })
    expect(mockApi.patch).toHaveBeenCalledWith('/notifications/n1/read')
  })

  it('shows empty state and error banner gracefully', async () => {
    mockApi.get.mockResolvedValueOnce({ success: true, data: { notifications: [] } })
    const empty = await render(<NotificationsScreen navigation={navigation} />)
    expect(hasText(empty, "You're all caught up")).toBe(true)

    mockApi.get.mockRejectedValueOnce(new Error('Network down'))
    const errored = await render(<NotificationsScreen navigation={navigation} />)
    expect(hasText(errored, 'Network down')).toBe(true)
  })
})

describe('SignatureScreen (ADR-0051 Slice 3)', () => {
  const validSig = 'data:image/png;base64,' + 'A'.repeat(240)

  it('renders amount summary, Clear and Done controls in Light and Dark', async () => {
    const r = await render(
      <SignatureScreen
        navigation={navigation}
        route={{ params: { invoiceId: 'inv-1', amountCents: 28600, customerName: 'Sarah Kowalski', jobTitle: 'Blocked drain, Kitchen' } }}
      />,
      'light',
    )
    expect(hasText(r, 'Sarah Kowalski agrees to pay for')).toBe(true)
    expect(hasText(r, 'Blocked drain, Kitchen')).toBe(true)
    expect(hasText(r, '$286.00')).toBe(true)
    expect(hasText(r, 'Sign above the line')).toBe(true)
    expect(pressable(r, 'Clear signature')).toBeDefined()
    expect(pressable(r, 'Done')).toBeDefined()

    const dark = await render(
      <SignatureScreen
        navigation={navigation}
        route={{ params: { invoiceId: 'inv-1', amountCents: 28600 } }}
      />,
      'dark',
    )
    expect(hasText(dark, '$286.00')).toBe(true)
  })

  it('saves signature via PATCH /invoices/:id/signature when online and queues offline', async () => {
    mockApi.patch.mockResolvedValue({ success: true, data: {} })
    const r = await render(
      <SignatureScreen
        navigation={navigation}
        route={{ params: { invoiceId: 'inv-1', amountCents: 28600 } }}
      />,
    )

    const canvas = r.root.findAll((n) => typeof n.props.onOK === 'function' && typeof n.props.onEnd === 'function')[0]
    expect(canvas).toBeDefined()

    await act(async () => {
      canvas.props.onEnd()
    })
    await act(async () => {
      await canvas.props.onOK(validSig)
    })

    expect(mockApi.patch).toHaveBeenCalledWith(
      '/invoices/inv-1/signature',
      expect.objectContaining({ invoiceId: 'inv-1', signatureData: validSig }),
    )
    expect(navigation.navigate).toHaveBeenCalledWith('Payment', { invoiceId: 'inv-1', amountCents: 28600 })

    // Offline path
    mockConnected = false
    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {})
    const rOff = await render(
      <SignatureScreen
        navigation={navigation}
        route={{ params: { invoiceId: 'inv-2', amountCents: 10000 } }}
      />,
    )
    const canvasOff = rOff.root.findAll((n) => typeof n.props.onOK === 'function' && typeof n.props.onEnd === 'function')[0]
    await act(async () => {
      canvasOff.props.onEnd()
    })
    await act(async () => {
      await canvasOff.props.onOK(validSig)
    })
    expect(saveOfflineSignature).toHaveBeenCalledWith('inv-2', validSig)
    expect(mockAddToQueue).toHaveBeenCalledWith(
      'SAVE_SIGNATURE',
      expect.objectContaining({ invoiceId: 'inv-2', signatureData: validSig }),
    )
    alertSpy.mockRestore()
  })
})
