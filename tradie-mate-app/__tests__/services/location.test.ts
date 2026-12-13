import Geolocation from '@react-native-community/geolocation'
import api, { ApiError } from '../../src/services/apiService'
import { startTracking, stopTracking } from '../../src/services/location'

jest.mock('../../src/services/apiService', () => {
  class MockApiError extends Error {
    mockStatus?: number
    code?: string
    constructor(message: string, mockStatus?: number, mockCode?: string) {
      super(message)
      this.mockStatus = mockStatus
      this.code = mockCode
    }
    get status() { return this.mockStatus }
  }
  return { __esModule: true, ApiError: MockApiError, default: { post: jest.fn() } }
})
jest.mock('@react-native-community/geolocation', () => ({
  __esModule: true,
  default: {
    requestAuthorization: jest.fn(),
    setRNConfiguration: jest.fn(),
    watchPosition: jest.fn(() => 7),
    clearWatch: jest.fn(),
  },
}))

const mockPost = api.post as jest.Mock
const geo = Geolocation as unknown as {
  setRNConfiguration: jest.Mock
  watchPosition: jest.Mock
  clearWatch: jest.Mock
}

function emitPosition(latitude: number, longitude: number) {
  const onPosition = geo.watchPosition.mock.calls[geo.watchPosition.mock.calls.length - 1][0]
  onPosition({ coords: { latitude, longitude, accuracy: 5, heading: null, speed: null } })
}

const batchCalls = () => mockPost.mock.calls.filter(([url]) => url === '/maps/location-batch')

describe('commute GPS tracking (ADR-0055)', () => {
  beforeEach(() => {
    mockPost.mockReset()
    mockPost.mockResolvedValue({ success: true })
    geo.watchPosition.mockClear()
    geo.clearWatch.mockClear()
    geo.setRNConfiguration.mockClear()
  })
  afterEach(async () => {
    await stopTracking()
  })

  it('enables iOS background updates and only watches once per job', async () => {
    await startTracking('job-1')
    await startTracking('job-1')
    expect(geo.setRNConfiguration).toHaveBeenCalledWith(expect.objectContaining({
      authorizationLevel: 'always',
      enableBackgroundLocationUpdates: true,
    }))
    expect(geo.watchPosition).toHaveBeenCalledTimes(1)
  })

  it('sends positions to the API only (no client Firestore write)', async () => {
    await startTracking('job-1')
    emitPosition(-27.47, 153.02)
    await Promise.resolve()
    const [[, body]] = batchCalls()
    expect(body).toEqual({
      jobId: 'job-1',
      points: [expect.objectContaining({ lat: -27.47, lng: 153.02 })],
    })
    expect(body.points[0]).not.toHaveProperty('job_id')
  })

  it('stops watching when the API says the commute is no longer active', async () => {
    mockPost.mockImplementation(async (url: string) => {
      if (url === '/maps/location-batch') throw new ApiError('ended', 409, 'TRACKING_NOT_ACTIVE')
      return { success: true }
    })
    await startTracking('job-1')
    // A full batch flushes straight away, whatever the timer says.
    for (let i = 0; i < 20; i += 1) emitPosition(-27.47 + i / 10_000, 153.02)
    await new Promise((resolve) => setImmediate(resolve))
    expect(geo.clearWatch).toHaveBeenCalledWith(7)
  })
})
