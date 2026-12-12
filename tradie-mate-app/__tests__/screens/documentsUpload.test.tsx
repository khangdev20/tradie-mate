import React from 'react'
import { AccessibilityInfo, Alert } from 'react-native'
import ReactTestRenderer, { act } from 'react-test-renderer'
import { pick, errorCodes } from '@react-native-documents/picker'
import { ThemeProvider } from '@tradiemate/ui-native'
import api from '../../src/services/apiService'
import { DocumentsScreen } from '../../src/screens/documents/DocumentsScreen'

type Renderer = ReactTestRenderer.ReactTestRenderer

jest.mock('../../src/services/apiService', () => ({
  __esModule: true,
  default: { get: jest.fn(), post: jest.fn(), patch: jest.fn(), delete: jest.fn() },
}))

let mockOnline = true
jest.mock('../../src/hooks/useNetworkState', () => ({
  useNetworkState: () => ({ status: mockOnline ? 'online' : 'offline', isConnected: mockOnline }),
}))

const mockApi = api as unknown as { get: jest.Mock; post: jest.Mock }
const mockPick = pick as jest.Mock
const body = (data: unknown) => Promise.resolve({ success: true, data })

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
  r.root.find(
    (n) => typeof n.type !== 'string' && n.props.accessibilityLabel === label && typeof n.props.onPress === 'function',
  )
const press = async (r: Renderer, label: string) => {
  await act(async () => {
    await byLabel(r, label).props.onPress()
  })
}

const pickedPdf = (over: Record<string, unknown> = {}) => ({
  uri: 'file:///tmp/licence.pdf',
  name: 'licence.pdf',
  type: 'application/pdf',
  nativeType: 'com.adobe.pdf',
  size: 1024 * 500,
  error: null,
  isVirtual: false,
  convertibleToMimeTypes: null,
  hasRequestedType: true,
  ...over,
})

beforeEach(() => {
  jest.clearAllMocks()
  mockOnline = true
  mockApi.get.mockImplementation(() => body({ documents: [] }))
})

afterEach(async () => {
  await act(async () => {
    live.forEach((r) => r.unmount())
  })
  live.length = 0
})

describe('Documents: upload', () => {
  it('makes no API call and shows no error when the picker is cancelled', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {})
    mockPick.mockRejectedValue(Object.assign(new Error('User cancelled'), { code: errorCodes.OPERATION_CANCELED }))

    const r = await render(<DocumentsScreen navigation={navigation} />)
    await press(r, 'Upload Trade Licence')

    expect(mockApi.post).not.toHaveBeenCalled()
    expect(alert).not.toHaveBeenCalled()
    alert.mockRestore()
  })

  it('posts multipart FormData with documentType and file, then reloads the list', async () => {
    let listCalls = 0
    mockApi.get.mockImplementation(() => {
      listCalls += 1
      if (listCalls === 1) return body({ documents: [] })
      return body({
        documents: [
          {
            id: 'doc-1',
            docType: 'TRADE_LICENCE',
            status: 'PENDING',
            createdAt: '2026-12-10T01:00:00.000Z',
          },
        ],
      })
    })
    mockPick.mockResolvedValue([pickedPdf()])
    mockApi.post.mockImplementation(() => body({ documentId: 'doc-1', status: 'PENDING', fileUrl: 'https://r2/doc-1.pdf' }))
    const appendSpy = jest.spyOn(FormData.prototype, 'append')

    const r = await render(<DocumentsScreen navigation={navigation} />)
    await press(r, 'Upload Trade Licence')

    expect(mockApi.post).toHaveBeenCalledTimes(1)
    const [url, formData, config] = mockApi.post.mock.calls[0]
    expect(url).toBe('/documents/upload')
    expect(formData).toBeInstanceOf(FormData)
    expect(config).toEqual({ headers: { 'Content-Type': 'multipart/form-data' } })
    expect(appendSpy).toHaveBeenNthCalledWith(1, 'documentType', 'TRADE_LICENCE')
    expect(appendSpy).toHaveBeenNthCalledWith(2, 'file', {
      uri: 'file:///tmp/licence.pdf',
      name: 'licence.pdf',
      type: 'application/pdf',
    })
    appendSpy.mockRestore()

    expect(mockApi.get).toHaveBeenCalledTimes(2)
    expect(hasText(r, 'Pending review')).toBe(true)
    expect(byLabel(r, 'Replace Trade Licence')).toBeTruthy()
  })

  it('shows a danger alert banner when a document is expired and renders in dark mode', async () => {
    mockApi.get.mockResolvedValue({
      success: true,
      data: {
        documents: [
          { id: 'd-exp', docType: 'POLICE_CHECK', status: 'EXPIRED', expiresAt: '2026-09-30T00:00:00.000Z', createdAt: '2026-01-01T00:00:00.000Z' },
        ],
      },
    })
    let r: Renderer
    await act(async () => {
      r = ReactTestRenderer.create(
        <ThemeProvider scheme="dark">
          <DocumentsScreen navigation={navigation} />
        </ThemeProvider>,
      )
    })
    live.push(r!)
    expect(hasText(r!, 'Police Check has expired')).toBe(true)
    expect(hasText(r!, 'Expired')).toBe(true)
    expect(hasText(r!, 'Upload document')).toBe(true)
  })

  it.each([
    [413, 'FILE_TOO_LARGE', 'too large'],
    [415, 'UNSUPPORTED_MEDIA_TYPE', 'JPEG, PNG, WEBP, or PDF'],
    [502, 'STORAGE_ERROR', 'Upload isn’t available right now. Try again later.'],
  ])('maps HTTP %i (%s) to plain error text and announces it', async (status, code, expected) => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {})
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility')
    mockPick.mockResolvedValue([pickedPdf()])
    mockApi.post.mockRejectedValue(Object.assign(new Error('raw error'), { status, code }))

    const r = await render(<DocumentsScreen navigation={navigation} />)
    await press(r, 'Upload Trade Licence')

    expect(alert).toHaveBeenCalledWith('Upload failed', expect.stringContaining(expected))
    expect(announce).toHaveBeenCalledWith(expect.stringContaining(expected))
    alert.mockRestore()
    announce.mockRestore()
  })

  it('disables upload buttons offline with "Connect to upload"', async () => {
    mockOnline = false
    const r = await render(<DocumentsScreen navigation={navigation} />)
    const button = byLabel(r, 'Upload Trade Licence')
    expect(button.props.disabled).toBe(true)
    expect(hasText(r, 'Connect to upload')).toBe(true)
  })
})
