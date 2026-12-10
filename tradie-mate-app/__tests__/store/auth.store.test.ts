import { useAuthStore } from '../../src/store/auth.store'
import { TokenStorage } from '../../src/services/tokenStorage'

const mockPost = jest.fn()
const mockGet = jest.fn()
const mockDelete = jest.fn()

jest.mock('../../src/services/apiService', () => {
  class ApiError extends Error {
    status?: number
    code?: string
    retryAfter?: number
    constructor(message: string, status?: number, code?: string, retryAfter?: number) {
      super(message)
      this.status = status
      this.code = code
      this.retryAfter = retryAfter
    }
  }
  return {
    __esModule: true,
    ApiError,
    default: {
      post: (...args: unknown[]) => mockPost(...args),
      get: (...args: unknown[]) => mockGet(...args),
      delete: (...args: unknown[]) => mockDelete(...args),
    },
  }
})

const session = { access_token: 'tok', tradie_id: 'tradie-1', first_name: 'Dave', is_new_user: true }

describe('auth store (ADR-0020)', () => {
  beforeEach(async () => {
    mockPost.mockReset()
    mockGet.mockReset().mockResolvedValue({})
    mockDelete.mockReset().mockResolvedValue({})
    await TokenStorage.clearSession()
    useAuthStore.setState({ isAuthenticated: false, tradieId: null, activeProvider: null, error: null })
  })

  it('registers with name, email, phone and password only', async () => {
    mockPost.mockResolvedValueOnce(session)
    await useAuthStore.getState().registerWithEmail({
      name: 'Dave Mitchell',
      email: 'dave@example.com',
      phone: '+61412345678',
      password: 'abcdefg1',
    })
    expect(mockPost).toHaveBeenCalledWith('/auth/email/register', {
      name: 'Dave Mitchell',
      email: 'dave@example.com',
      phone: '+61412345678',
      password: 'abcdefg1',
    })
    expect(useAuthStore.getState().isAuthenticated).toBe(true)
  })

  it('sends the session on OTP routes only when signed in (attach mode)', async () => {
    mockPost.mockResolvedValueOnce({ message: 'OTP sent' })
    await useAuthStore.getState().sendOtp('+61412345678')
    expect(mockPost).toHaveBeenLastCalledWith('/auth/otp/send', { phone: '+61412345678' }, undefined)

    mockPost.mockResolvedValueOnce(session)
    await useAuthStore.getState().registerWithEmail({ name: 'D', email: 'd@example.com', phone: '0412345678', password: 'abcdefg1' })
    mockPost.mockResolvedValueOnce({ message: 'OTP sent' })
    await useAuthStore.getState().sendOtp('+61412345678')
    expect(mockPost).toHaveBeenLastCalledWith('/auth/otp/send', { phone: '+61412345678' }, {
      headers: { Authorization: 'Bearer tok' },
    })
  })

  it('posts the token and password to reset-password and rethrows failures', async () => {
    mockPost.mockResolvedValueOnce({})
    await useAuthStore.getState().resetPassword('t0ken', 'abcdefg1')
    expect(mockPost).toHaveBeenLastCalledWith('/auth/email/reset-password', { token: 't0ken', password: 'abcdefg1' })

    mockPost.mockRejectedValueOnce(new Error('RESET_TOKEN_INVALID'))
    await expect(useAuthStore.getState().resetPassword('old', 'abcdefg1')).rejects.toThrow('RESET_TOKEN_INVALID')
    mockPost.mockRejectedValueOnce(new Error('offline'))
    await expect(useAuthStore.getState().forgotPassword('a@b.co')).rejects.toThrow('offline')
  })

  describe('logout removes this device push token', () => {
    const signIn = async () => {
      mockPost.mockResolvedValueOnce(session)
      await useAuthStore.getState().registerWithEmail({ name: 'D', email: 'd@example.com', phone: '0412345678', password: 'abcdefg1' })
      mockPost.mockResolvedValue({})
    }

    it('deletes the FCM token while the session is still valid', async () => {
      await signIn()
      await useAuthStore.getState().logout()
      expect(mockDelete).toHaveBeenCalledWith('/devices/fcm-token', { data: { token: 'test-fcm-token-1234567890' } })
      const deleteOrder = mockDelete.mock.invocationCallOrder[0]
      const logoutOrder = mockPost.mock.invocationCallOrder[mockPost.mock.calls.findIndex(([url]) => url === '/auth/logout')]
      expect(deleteOrder).toBeLessThan(logoutOrder)
    })

    it('still signs out when removing the token fails', async () => {
      await signIn()
      mockDelete.mockRejectedValueOnce(new Error('Network Error'))
      const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
      await useAuthStore.getState().logout()
      expect(useAuthStore.getState().isAuthenticated).toBe(false)
      warn.mockRestore()
    })
  })
})
