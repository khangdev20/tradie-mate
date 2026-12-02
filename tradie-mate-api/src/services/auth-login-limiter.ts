import { createHmac, randomUUID } from 'node:crypto'
import { env } from '../config/env'
import { redis } from '../utils/redis'

const LOGIN_WINDOW_MS = 15 * 60 * 1000
const FORGOT_WINDOW_MS = 60 * 60 * 1000

function emailKey(email: string) {
  return createHmac('sha256', env.JWT_SECRET).update(email.trim().toLowerCase()).digest('hex')
}

async function withRedisTimeout<T>(work: Promise<T>) {
  if (redis.status !== 'ready') throw new Error('Auth rate limiter is unavailable')
  let timer: ReturnType<typeof setTimeout> | undefined
  const deadline = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => reject(new Error('Auth rate limiter timed out')), 3000)
  })
  try {
    return await Promise.race([work, deadline])
  } finally {
    clearTimeout(timer)
  }
}

function assertWait(wait: unknown) {
  if (typeof wait !== 'number' || !Number.isSafeInteger(wait) || wait < 0) {
    throw new Error('Auth rate limiter returned an invalid result')
  }
  return wait
}

// Peek whether the windows are already full. Does not add a hit.
const peekScript = `
  local time = redis.call('TIME')
  local now = time[1] * 1000 + math.floor(time[2] / 1000)
  local window = tonumber(ARGV[1])
  local function remaining(key, max)
    redis.call('ZREMRANGEBYSCORE', key, '-inf', now - window)
    local count = redis.call('ZCARD', key)
    if count < max then return 0 end
    local boundary = redis.call('ZRANGE', key, count - max, count - max, 'WITHSCORES')
    return tonumber(boundary[2]) + window - now
  end
  return math.ceil(math.max(
    remaining(KEYS[1], tonumber(ARGV[2])),
    remaining(KEYS[2], tonumber(ARGV[3]))
  ) / 1000)
`

// Add a failure hit when under the limit; otherwise return seconds to wait.
const recordScript = `
  local time = redis.call('TIME')
  local now = time[1] * 1000 + math.floor(time[2] / 1000)
  local window = tonumber(ARGV[2])
  local function remaining(key, max)
    redis.call('ZREMRANGEBYSCORE', key, '-inf', now - window)
    local count = redis.call('ZCARD', key)
    if count < max then return 0 end
    local boundary = redis.call('ZRANGE', key, count - max, count - max, 'WITHSCORES')
    return tonumber(boundary[2]) + window - now
  end
  local wait = math.max(
    remaining(KEYS[1], tonumber(ARGV[3])),
    remaining(KEYS[2], tonumber(ARGV[4]))
  )
  if wait > 0 then return math.ceil(wait / 1000) end
  for _, key in ipairs(KEYS) do
    redis.call('ZADD', key, now, ARGV[1])
    redis.call('PEXPIRE', key, window)
  end
  return 0
`

async function peek(keys: [string, string], windowMs: number, emailMax: number, ipMax: number) {
  return assertWait(await withRedisTimeout(
    redis.eval(peekScript, 2, keys[0], keys[1], String(windowMs), String(emailMax), String(ipMax)),
  ))
}

async function record(keys: [string, string], windowMs: number, emailMax: number, ipMax: number) {
  return assertWait(await withRedisTimeout(
    redis.eval(recordScript, 2, keys[0], keys[1], randomUUID(), String(windowMs), String(emailMax), String(ipMax)),
  ))
}

export async function checkLoginLimit(email: string, ip: string) {
  return peek(
    [`auth:{login}:email:${emailKey(email)}`, `auth:{login}:ip:${ip}`],
    LOGIN_WINDOW_MS,
    5,
    20,
  )
}

/** Records a failed login. Returns seconds to wait if this failure crossed the limit. */
export async function recordLoginFailure(email: string, ip: string) {
  return record(
    [`auth:{login}:email:${emailKey(email)}`, `auth:{login}:ip:${ip}`],
    LOGIN_WINDOW_MS,
    5,
    20,
  )
}

export async function clearLoginFailures(email: string) {
  if (redis.status !== 'ready') throw new Error('Auth rate limiter is unavailable')
  await withRedisTimeout(redis.del(`auth:{login}:email:${emailKey(email)}`))
}

/** Reserve a forgot-password send. Returns seconds to wait, or 0 when allowed. */
export async function reserveForgotPassword(email: string, ip: string) {
  return record(
    [`auth:{forgot}:email:${emailKey(email)}`, `auth:{forgot}:ip:${ip}`],
    FORGOT_WINDOW_MS,
    3,
    10,
  )
}
