import { createHash, createHmac, randomBytes } from 'node:crypto'
import { eq, sql } from 'drizzle-orm'
import { db, type DbTransaction } from '../config/db'
import { apiKeys } from '../db/schema/partner'
import { env } from '../config/env'
import { AppError } from '../utils/errors'
import type { PartnerScope } from '@tradiemate/contracts'

export type ResolvedApiKey = {
  id: string
  orgId: string
  keyType: 'publishable' | 'secret'
  scopes: PartnerScope[]
}

function pepper(): string {
  return env.API_KEY_PEPPER ?? env.JWT_SECRET
}

export function hashApiKey(rawKey: string): string {
  return createHmac('sha256', pepper()).update(rawKey, 'utf8').digest('hex')
}

export function mintApiKey(kind: 'publishable' | 'secret'): { raw: string; prefix: string; hash: string } {
  const token = randomBytes(24).toString('base64url')
  const raw = kind === 'publishable' ? `pk_live_${token}` : `sk_live_${token}`
  return { raw, prefix: raw.slice(0, 16), hash: hashApiKey(raw) }
}

export async function createOrgApiKey(params: {
  orgId: string
  name: string
  keyType: 'publishable' | 'secret'
  scopes: PartnerScope[]
  exec?: typeof db | DbTransaction
}) {
  const exec = params.exec ?? db
  const minted = mintApiKey(params.keyType)
  const [row] = await exec.insert(apiKeys).values({
    orgId: params.orgId,
    name: params.name,
    keyPrefix: minted.prefix,
    keyHash: minted.hash,
    keyType: params.keyType,
    scopes: params.scopes,
  }).returning()
  return { key: row, raw: minted.raw }
}

export async function resolveApiKey(rawAuthorization: string | undefined): Promise<ResolvedApiKey> {
  if (!rawAuthorization?.startsWith('Bearer ')) {
    throw new AppError('Partner API key required.', 401, 'UNAUTHORIZED')
  }
  const raw = rawAuthorization.slice('Bearer '.length).trim()
  if (!raw.startsWith('pk_live_') && !raw.startsWith('sk_live_')) {
    throw new AppError('Invalid partner API key.', 401, 'UNAUTHORIZED')
  }

  const hash = hashApiKey(raw)
  const [row] = await db.execute<{
    id: string
    org_id: string
    key_type: string
    scopes: string[] | null
    revoked_at: Date | null
  }>(sql`select * from app_private.resolve_api_key(${hash})`)

  if (!row) throw new AppError('Invalid partner API key.', 401, 'UNAUTHORIZED')
  if (row.revoked_at) throw new AppError('Partner API key has been revoked.', 401, 'API_KEY_REVOKED')

  void db.update(apiKeys).set({ lastUsedAt: new Date(), updatedAt: new Date() })
    .where(eq(apiKeys.id, row.id)).catch(() => undefined)

  return {
    id: row.id,
    orgId: row.org_id,
    keyType: row.key_type as 'publishable' | 'secret',
    scopes: (row.scopes ?? []) as PartnerScope[],
  }
}

export function requireScope(key: ResolvedApiKey, scope: PartnerScope) {
  if (!key.scopes.includes(scope)) {
    throw new AppError(`Missing required scope: ${scope}`, 403, 'SCOPE_DENIED', { required: scope })
  }
}

export function fingerprint(rawKey: string): string {
  return createHash('sha256').update(rawKey).digest('hex').slice(0, 12)
}
