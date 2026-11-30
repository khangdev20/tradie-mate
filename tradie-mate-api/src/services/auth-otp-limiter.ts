import { createHmac, randomUUID } from 'node:crypto'
import { env } from '../config/env'
import { redis } from '../utils/redis'

export const OTP_EXPIRY_SECONDS = 300
export const OTP_SEND_PATH = '/phone-number/send-otp'

export function normalizeAustralianPhone(value: unknown) {
  if (typeof value !== 'string') return null
  const compact = value.replace(/[\s()-]/g, '')
  const phone = compact.startsWith('04') ? `+61${compact.slice(1)}` : compact
  return /^\+614[0-9]{8}$/.test(phone) ? phone : null
}

// Reserve both rolling-window slots together. Redis TIME keeps the window consistent across API instances.
const reserveSend = `
  local time = redis.call('TIME')
  local now = time[1] * 1000 + math.floor(time[2] / 1000)
  local window = 3600000
  local function remaining(key, max)
    redis.call('ZREMRANGEBYSCORE', key, '-inf', now - window)
    local count = redis.call('ZCARD', key)
    if count < max then return 0 end
    local boundary = redis.call('ZRANGE', key, count - max, count - max, 'WITHSCORES')
    return tonumber(boundary[2]) + window - now
  end
  local phoneWait = remaining(KEYS[1], 5)
  local ipWait = remaining(KEYS[2], 20)
  local latest = redis.call('ZRANGE', KEYS[1], -1, -1, 'WITHSCORES')
  local cooldown = latest[2] and tonumber(latest[2]) + 30000 - now or 0
  local wait = math.max(phoneWait, ipWait, cooldown)
  if wait > 0 then return math.ceil(wait / 1000) end
  for _, key in ipairs(KEYS) do
    redis.call('ZADD', key, now, ARGV[1])
    redis.call('PEXPIRE', key, window)
  end
  return 0
`

export async function reserveOtpSend(phone: string, ip: string) {
  if (redis.status !== 'ready') throw new Error('OTP rate limiter is unavailable')
  const phoneKey = createHmac('sha256', env.JWT_SECRET).update(phone).digest('hex')
  let timer: ReturnType<typeof setTimeout> | undefined
  const deadline = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => reject(new Error('OTP rate limiter timed out')), 3000)
  })
  try {
    const reservation = redis.eval(reserveSend, 2, `auth:{otp}:phone:${phoneKey}`, `auth:{otp}:ip:${ip}`, randomUUID())
    const wait = await Promise.race([reservation, deadline])
    if (typeof wait !== 'number' || !Number.isSafeInteger(wait) || wait < 0) {
      throw new Error('OTP rate limiter returned an invalid result')
    }
    return wait
  } finally {
    clearTimeout(timer)
  }
}
