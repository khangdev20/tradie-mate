import React from 'react'
import { Alert } from 'react-native'
import ReactTestRenderer, { act } from 'react-test-renderer'
import { ThemeProvider } from '@tradiemate/ui-native'
import api from '../../src/services/apiService'
import { InvoiceDetailScreen } from '../../src/screens/invoices/InvoiceDetailScreen'

type Renderer = ReactTestRenderer.ReactTestRenderer

jest.mock('../../src/services/apiService', () => ({
  __esModule: true,
  default: { get: jest.fn(), post: jest.fn(), patch: jest.fn(), delete: jest.fn() },
}))
let mockOnline = true
jest.mock('../../src/hooks/useNetworkState', () => ({
  useNetworkState: () => ({ status: mockOnline ? 'online' : 'offline', isConnected: mockOnline }),
}))
jest.mock('../../src/hooks/useOfflineQueue', () => ({ useOfflineQueue: () => ({ queue: [], addToQueue: jest.fn() }) }))
let mockRole: 'owner' | 'manager' | 'tradie' = 'owner'
jest.mock('../../src/store/auth.store', () => ({
  useAuthStore: (select: (s: unknown) => unknown) =>
    select({ profileContext: { activeProfile: { id: 'p1', orgId: 'o1', orgName: 'Dave Plumbing', role: mockRole } } }),
}))

const mockApi = api as unknown as { get: jest.Mock; post: jest.Mock; patch: jest.Mock; delete: jest.Mock }
const body = (data: unknown) => Promise.resolve({ success: true, data })

const navigation = { navigate: jest.fn(), goBack: jest.fn(), addListener: jest.fn(() => jest.fn()) }
const live: Renderer[] = []

async function render(node: React.ReactElement): Promise<Renderer> {
  let r: Renderer
  await act(async () => {
    r = ReactTestRenderer.create(<ThemeProvider scheme="light">{node}</ThemeProvider>)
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
const byLabel = (r: Renderer, label: string) =>
  r.root.find((n) => typeof n.type !== 'string' && n.props.accessibilityLabel === label && typeof n.props.onPress === 'function')
const press = async (r: Renderer, label: string) => {
  await act(async () => {
    byLabel(r, label).props.onPress()
  })
}

beforeEach(() => {
  jest.clearAllMocks()
  mockOnline = true
  mockRole = 'owner'
})

afterEach(async () => {
  await act(async () => {
    live.forEach((r) => r.unmount())
  })
  live.length = 0
})

const invoice = (over: Record<string, unknown> = {}) => ({
  id: 'i1',
  invoiceNumber: 'INV-0002',
  status: 'SENT',
  subtotalCents: 50000,
  gstCents: 5000,
  totalCents: 55000,
  jobId: null,
  createdAt: '2026-11-09T01:00:00.000Z',
  dueAt: null,
  paidAt: null,
  ...over,
})

const open = (over: Record<string, unknown> = {}) =>
  render(<InvoiceDetailScreen navigation={navigation} route={{ params: { invoice: invoice(over) } }} />)

const confirmButtons = (alert: jest.SpyInstance) => {
  const call = alert.mock.calls[alert.mock.calls.length - 1] as any
  return { title: call[0] as string, message: call[1] as string, buttons: call[2] as any[] }
}

describe('Invoice detail: Mark as paid', () => {
  it.each(['PAID', 'VOID'])('is hidden for a %s invoice', async (status) => {
    const r = await open({ status })
    expect(r.root.findAll((n) => n.props.accessibilityLabel === 'Mark INV-0002 as paid').length).toBe(0)
  })

  it('asks how it was paid, then confirms with number, amount and method before PATCH', async () => {
    mockApi.patch.mockImplementation(() => body({ invoiceId: 'i1', status: 'PAID', alreadyPaid: false }))
    mockApi.get.mockImplementation(() => body({ invoices: [invoice({ status: 'PAID', paidAt: '2026-12-10T01:00:00.000Z' })] }))
    const alert = jest.spyOn(Alert, 'alert')
    const r = await open()

    await press(r, 'Mark INV-0002 as paid')
    expect(hasText(r, 'How was it paid?')).toBe(true)
    await press(r, 'Bank transfer')
    expect(mockApi.patch).not.toHaveBeenCalled()

    const { title, message, buttons } = confirmButtons(alert)
    expect(title).toBe('Mark as paid?')
    expect(message).toContain('INV-0002 ($550.00)')
    expect(message).toContain('bank transfer')
    await act(async () => {
      await buttons.find((b) => b.text === 'Mark as paid').onPress()
    })
    expect(mockApi.patch).toHaveBeenCalledWith('/invoices/i1/paid', { paymentMethod: 'BANK_TRANSFER' })
    expect(hasText(r, 'Paid')).toBe(true)
    expect(r.root.findAll((n) => n.props.accessibilityLabel === 'Mark INV-0002 as paid').length).toBe(0)
  })

  it('makes no call when the method sheet is cancelled', async () => {
    const alert = jest.spyOn(Alert, 'alert')
    const r = await open()
    await press(r, 'Mark INV-0002 as paid')
    expect(hasText(r, 'How was it paid?')).toBe(true)
    await press(r, 'Cancel')
    expect(alert).not.toHaveBeenCalled()
    expect(mockApi.patch).not.toHaveBeenCalled()
  })

  it('makes no call when the confirmation is cancelled', async () => {
    const alert = jest.spyOn(Alert, 'alert')
    const r = await open()
    await press(r, 'Mark INV-0002 as paid')
    await press(r, 'Cash')
    const { buttons } = confirmButtons(alert)
    await act(async () => {
      buttons.find((b) => b.text === 'Cancel').onPress?.()
    })
    expect(mockApi.patch).not.toHaveBeenCalled()
  })

  it('tells the tradie when it was already paid', async () => {
    mockApi.patch.mockImplementation(() => body({ invoiceId: 'i1', status: 'PAID', alreadyPaid: true }))
    mockApi.get.mockImplementation(() => body({ invoices: [] }))
    const alert = jest.spyOn(Alert, 'alert')
    const r = await open()
    await press(r, 'Mark INV-0002 as paid')
    await press(r, 'Cash')
    await act(async () => {
      await confirmButtons(alert).buttons.find((b) => b.text === 'Mark as paid').onPress()
    })
    expect(mockApi.patch).toHaveBeenCalledWith('/invoices/i1/paid', { paymentMethod: 'CASH' })
    expect(alert).toHaveBeenLastCalledWith('Already paid', 'This invoice was already paid.')
  })

  it('shows the API message for a 409', async () => {
    mockApi.patch.mockRejectedValue(Object.assign(new Error('Resolve the card payment before recording a manual payment.'), { status: 409 }))
    const alert = jest.spyOn(Alert, 'alert')
    const r = await open()
    await press(r, 'Mark INV-0002 as paid')
    await press(r, 'Cash')
    await act(async () => {
      await confirmButtons(alert).buttons.find((b) => b.text === 'Mark as paid').onPress()
    })
    expect(alert).toHaveBeenLastCalledWith('Couldn’t mark as paid', 'Resolve the card payment before recording a manual payment.')
    expect(hasText(r, 'Awaiting payment')).toBe(true)
  })

  it('is disabled offline with a reason', async () => {
    mockOnline = false
    const r = await open()
    const button = r.root.find((n) => n.props.accessibilityLabel === 'Mark INV-0002 as paid' && typeof n.props.onPress === 'function')
    expect(button.props.disabled).toBe(true)
    expect(hasText(r, 'Connect to record a payment')).toBe(true)
  })
})
