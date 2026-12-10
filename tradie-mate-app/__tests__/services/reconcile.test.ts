import api from '../../src/services/apiService'
import { reconcileOpenPayments } from '../../src/services/stripeTerminal'

jest.mock('../../src/services/apiService', () => ({
  __esModule: true,
  ApiError: class extends Error {},
  default: { post: jest.fn() },
}))
const mockPost = api.post as jest.Mock

describe('reconcileOpenPayments on app open', () => {
  it('asks the API to reconcile open payments', async () => {
    mockPost.mockResolvedValueOnce({ success: true, data: { results: [] } })
    await reconcileOpenPayments()
    expect(mockPost).toHaveBeenCalledWith('/payments/reconcile', {})
  })

  it('logs a warning instead of failing silently', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
    const error = new Error('Network Error')
    mockPost.mockRejectedValueOnce(error)
    await expect(reconcileOpenPayments()).resolves.toBeUndefined()
    expect(warn).toHaveBeenCalledWith('Payment reconcile on app open failed:', error)
    warn.mockRestore()
  })
})
