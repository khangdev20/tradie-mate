import { z } from 'zod'

/**
 * Core -> website outbox events.
 *
 * Mỗi loại event được định nghĩa MỘT lần ở đây (ADR-0006, mục Entitlement sync).
 * Core ghi event vào bảng `outbox` trong cùng transaction với thay đổi dữ liệu,
 * worker gửi sang business dưới dạng webhook ký HMAC và retry tới khi nhận 200.
 *
 * Mọi payload có `version` (monotonic theo org) để business upsert idempotent và
 * bỏ qua event đến sai thứ tự.
 */

export const EVENT_TYPES = [
  'entitlements.changed',
  'document.checked',
  'document.expired',
  'member.added',
  'member.removed',
  'review.added',
  'account.deleted',
] as const

export type EventType = (typeof EVENT_TYPES)[number]

const baseEvent = z.object({
  id: z.string().uuid(),
  type: z.enum(EVENT_TYPES),
  orgId: z.string().uuid(),
  version: z.number().int().nonnegative(),
  occurredAt: z.string().datetime(),
})

export const entitlementsChangedEvent = baseEvent.extend({
  type: z.literal('entitlements.changed'),
  flags: z.record(z.union([z.boolean(), z.number()])),
})

export const documentCheckedEvent = baseEvent.extend({
  type: z.literal('document.checked'),
  memberId: z.string().uuid(),
  documentKind: z.string(),
  checkedAt: z.string().datetime(),
  expiresAt: z.string().datetime().nullable(),
})

export const documentExpiredEvent = baseEvent.extend({
  type: z.literal('document.expired'),
  memberId: z.string().uuid(),
  documentKind: z.string(),
})

export const memberAddedEvent = baseEvent.extend({
  type: z.literal('member.added'),
  memberId: z.string().uuid(),
  role: z.enum(['owner', 'manager', 'tradie']),
})

export const memberRemovedEvent = baseEvent.extend({
  type: z.literal('member.removed'),
  memberId: z.string().uuid(),
})

export const reviewAddedEvent = baseEvent.extend({
  type: z.literal('review.added'),
  reviewId: z.string().uuid(),
  memberId: z.string().uuid(),
})

export const accountDeletedEvent = baseEvent.extend({
  type: z.literal('account.deleted'),
  userId: z.string().uuid(),
})

export const coreEvent = z.discriminatedUnion('type', [
  entitlementsChangedEvent,
  documentCheckedEvent,
  documentExpiredEvent,
  memberAddedEvent,
  memberRemovedEvent,
  reviewAddedEvent,
  accountDeletedEvent,
])

export type CoreEvent = z.infer<typeof coreEvent>
export type EntitlementsChangedEvent = z.infer<typeof entitlementsChangedEvent>

export function parseCoreEvent(input: unknown): CoreEvent {
  return coreEvent.parse(input)
}
