import { pgTable, uuid, varchar, integer, jsonb, text, timestamp, pgEnum, index, unique } from 'drizzle-orm/pg-core'
import { sql } from 'drizzle-orm'

/**
 * Outbox cho đồng bộ một chiều core -> business (ADR-0007, triển khai cơ chế
 * đã chốt ở ADR-0006).
 *
 * Mỗi event được ghi TRONG CÙNG transaction với thay đổi dữ liệu (ví dụ cập nhật
 * subscription). Worker `outbox-dispatch` gửi sang business dưới dạng webhook ký
 * HMAC và retry với backoff tới khi nhận 2xx. "Đến trễ được, mất thì không".
 *
 * `org_id` = `tradie_groups.id` (ADR-0007 chốt: bước đệm, chưa có bảng org thật).
 * `version` monotonic theo org (giữ ở bảng org_versions), để business upsert
 * idempotent và bỏ qua event đến sai thứ tự.
 */

export const outboxStatusEnum = pgEnum('outbox_status', ['pending', 'sent', 'failed'])

export const outbox = pgTable('outbox', {
  id:            uuid('id').primaryKey().default(sql`gen_random_uuid()`),
  orgId:         uuid('org_id').notNull(),
  type:          varchar('type', { length: 80 }).notNull(), // khớp EVENT_TYPES trong @tradiemate/contracts
  version:       integer('version').notNull(),
  payload:       jsonb('payload').notNull(),                // CoreEvent đã validate zod
  status:        outboxStatusEnum('status').default('pending').notNull(),
  attempts:      integer('attempts').default(0).notNull(),
  lastError:     text('last_error'),
  nextAttemptAt: timestamp('next_attempt_at', { withTimezone: true }).default(sql`now()`).notNull(),
  createdAt:     timestamp('created_at', { withTimezone: true }).default(sql`now()`).notNull(),
  sentAt:        timestamp('sent_at', { withTimezone: true }),
}, (t) => [
  index('outbox_dispatch_idx').on(t.status, t.nextAttemptAt),
  unique('outbox_org_version_type_idx').on(t.orgId, t.version, t.type),
])

/** Version monotonic theo org; tăng trong cùng transaction với mỗi event. */
export const orgVersions = pgTable('org_versions', {
  orgId:     uuid('org_id').primaryKey(),
  version:   integer('version').default(0).notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).default(sql`now()`).notNull(),
})
