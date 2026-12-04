import {
  pgTable, uuid, text, varchar, timestamp, boolean, integer, jsonb, index, unique, foreignKey, check,
} from 'drizzle-orm/pg-core'
import { sql } from 'drizzle-orm'
import { organisations } from './teams'

export const apiKeys = pgTable('api_keys', {
  id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
  orgId: uuid('org_id').notNull(),
  name: text('name').notNull(),
  keyPrefix: varchar('key_prefix', { length: 24 }).notNull(),
  keyHash: text('key_hash').notNull(),
  keyType: varchar('key_type', { length: 16 }).notNull(), // publishable | secret
  scopes: text('scopes').array().notNull().default(sql`'{}'`),
  revokedAt: timestamp('revoked_at', { withTimezone: true }),
  lastUsedAt: timestamp('last_used_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).default(sql`now()`).notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).default(sql`now()`).notNull(),
}, (table) => [
  foreignKey({ name: 'api_keys_org_fk', columns: [table.orgId], foreignColumns: [organisations.id] }).onDelete('cascade'),
  unique('api_keys_key_hash_unique').on(table.keyHash),
  unique('api_keys_key_prefix_unique').on(table.keyPrefix),
  index('api_keys_org_idx').on(table.orgId),
  check('api_keys_type_check', sql`${table.keyType} IN ('publishable', 'secret')`),
])

export const webhookEndpoints = pgTable('webhook_endpoints', {
  id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
  orgId: uuid('org_id').notNull(),
  url: text('url').notNull(),
  secret: text('secret').notNull(),
  subscribedEvents: text('subscribed_events').array().notNull().default(sql`'{}'`),
  isActive: boolean('is_active').notNull().default(true),
  revokedAt: timestamp('revoked_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).default(sql`now()`).notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).default(sql`now()`).notNull(),
}, (table) => [
  foreignKey({ name: 'webhook_endpoints_org_fk', columns: [table.orgId], foreignColumns: [organisations.id] }).onDelete('cascade'),
  unique('webhook_endpoints_org_id_id_key').on(table.orgId, table.id),
  index('webhook_endpoints_org_idx').on(table.orgId),
])

export const webhookDeliveries = pgTable('webhook_deliveries', {
  id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
  orgId: uuid('org_id').notNull(),
  endpointId: uuid('endpoint_id').notNull(),
  eventId: uuid('event_id').notNull(),
  eventType: varchar('event_type', { length: 80 }).notNull(),
  payload: jsonb('payload').notNull(),
  status: varchar('status', { length: 16 }).notNull().default('pending'),
  attemptCount: integer('attempt_count').notNull().default(0),
  nextAttemptAt: timestamp('next_attempt_at', { withTimezone: true }).default(sql`now()`).notNull(),
  lastError: text('last_error'),
  responseStatus: integer('response_status'),
  leaseId: uuid('lease_id'),
  leaseUntil: timestamp('lease_until', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).default(sql`now()`).notNull(),
  deliveredAt: timestamp('delivered_at', { withTimezone: true }),
}, (table) => [
  foreignKey({ name: 'webhook_deliveries_org_fk', columns: [table.orgId], foreignColumns: [organisations.id] }).onDelete('cascade'),
  foreignKey({
    name: 'webhook_deliveries_endpoint_fk',
    columns: [table.orgId, table.endpointId],
    foreignColumns: [webhookEndpoints.orgId, webhookEndpoints.id],
  }).onDelete('cascade'),
  unique('webhook_deliveries_idempotent').on(table.orgId, table.endpointId, table.eventId),
  index('webhook_deliveries_dispatch_idx').on(table.status, table.nextAttemptAt),
  check('webhook_deliveries_status_check', sql`${table.status} IN ('pending', 'delivered', 'failed')`),
])
