import { pgTable, uuid, varchar, integer, jsonb, text, timestamp, pgEnum, index, unique } from 'drizzle-orm/pg-core'
import { sql } from 'drizzle-orm'

/**
 * Outbox for one-way sync from core to business (ADR-0007 implements the mechanism
 * agreed in ADR-0006).
 *
 * Write each event in the same transaction as the data change (e.g. a subscription
 * update). The `outbox-dispatch` worker sends the business service an
 * HMAC-signed webhook and retries with backoff until it gets a 2xx. Late delivery is acceptable. Event loss is unacceptable.
 *
 * `org_id` = `organisations.id` (ADR-0007, ADR-0010).
 * `version` increases per org and is stored in org_versions so business can upsert
 * idempotently and ignore out-of-order events.
 */

export const outboxStatusEnum = pgEnum('outbox_status', ['pending', 'sent', 'failed'])

export const outbox = pgTable('outbox', {
  id:            uuid('id').primaryKey().default(sql`gen_random_uuid()`),
  orgId:         uuid('org_id').notNull(),
  type:          varchar('type', { length: 80 }).notNull(), // matches EVENT_TYPES in @tradiemate/contracts
  version:       integer('version').notNull(),
  payload:       jsonb('payload').notNull(),                // CoreEvent validated by Zod
  status:        outboxStatusEnum('status').default('pending').notNull(),
  attempts:      integer('attempts').default(0).notNull(),
  leaseId: uuid('lease_id'),
  leaseUntil: timestamp('lease_until', { withTimezone: true }),
  lastError:     text('last_error'),
  nextAttemptAt: timestamp('next_attempt_at', { withTimezone: true }).default(sql`now()`).notNull(),
  createdAt:     timestamp('created_at', { withTimezone: true }).default(sql`now()`).notNull(),
  sentAt:        timestamp('sent_at', { withTimezone: true }),
}, (t) => [
  index('outbox_dispatch_idx').on(t.status, t.nextAttemptAt),
  unique('outbox_org_version_type_idx').on(t.orgId, t.version, t.type),
])

/** Monotonic version per org, incremented in the same transaction as each event. */
export const orgVersions = pgTable('org_versions', {
  orgId:     uuid('org_id').primaryKey(),
  version:   integer('version').default(0).notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).default(sql`now()`).notNull(),
})
