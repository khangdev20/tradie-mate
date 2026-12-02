import { beforeEach, describe, expect, it, vi } from 'vitest'

const { redisEval, redisDel, redisStatus } = vi.hoisted(() => ({
  redisEval: vi.fn(),
  redisDel: vi.fn(),
  redisStatus: { value: 'ready' as string },
}))

vi.mock('../../src/utils/redis', () => ({
  redis: {
    get status() { return redisStatus.value },
    eval: redisEval,
    del: redisDel,
  },
}))

import {
  checkLoginLimit,
  clearLoginFailures,
  recordLoginFailure,
  reserveForgotPassword,
} from '../../src/services/auth-login-limiter'

describe('auth login / forgot limiters', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    redisStatus.value = 'ready'
  })

  it('checks login windows without recording a hit', async () => {
    redisEval.mockResolvedValueOnce(0)
    await expect(checkLoginLimit('dave@tradiemate.com', '203.0.113.10')).resolves.toBe(0)
    expect(redisEval.mock.calls[0][0]).toContain('ZCARD')
    expect(redisEval.mock.calls[0]).toEqual(expect.arrayContaining([
      2,
      expect.stringContaining('auth:{login}:email:'),
      'auth:{login}:ip:203.0.113.10',
    ]))
  })

  it('records a failure and returns the wait when the window is full', async () => {
    redisEval.mockResolvedValueOnce(120)
    await expect(recordLoginFailure('dave@tradiemate.com', '203.0.113.10')).resolves.toBe(120)
  })

  it('clears the email failure key after a successful login', async () => {
    redisDel.mockResolvedValueOnce(1)
    await clearLoginFailures('dave@tradiemate.com')
    expect(redisDel).toHaveBeenCalledWith(expect.stringContaining('auth:{login}:email:'))
  })

  it('reserves forgot-password sends with the hour window', async () => {
    redisEval.mockResolvedValueOnce(0)
    await expect(reserveForgotPassword('dave@tradiemate.com', '203.0.113.10')).resolves.toBe(0)
    expect(redisEval.mock.calls[0]).toEqual(expect.arrayContaining([
      expect.stringContaining('auth:{forgot}:email:'),
      'auth:{forgot}:ip:203.0.113.10',
    ]))
  })

  it('fails closed when Redis is not ready', async () => {
    redisStatus.value = 'end'
    await expect(checkLoginLimit('dave@tradiemate.com', '203.0.113.10')).rejects.toThrow(/unavailable/i)
  })
})
