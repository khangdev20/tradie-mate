import { sql } from 'drizzle-orm'
import { check, index, jsonb, pgEnum, pgTable, pgView, primaryKey, text, timestamp, unique, uuid } from 'drizzle-orm/pg-core'

export const idempotencyStatus = pgEnum('idempotency_status', ['processing', 'completed', 'failed'])

// The migration partitions by at. PostgreSQL includes it in every unique key.
export const auditLog = pgTable('audit_log', {
  id: uuid('id').notNull(), // UUID v7 supplied by the writer
  at: timestamp('at', { withTimezone: true }).defaultNow().notNull(),
  orgId: uuid('org_id').notNull(),
  // Historical actor identifiers survive the deletion of the original records.
  accountId: uuid('account_id'),
  profileId: uuid('profile_id'),
  action: text('action').notNull(),
  entity: text('entity').notNull(),
  entityId: uuid('entity_id'),
  changes: jsonb('changes').$type<Record<string, unknown>>(),
  requestId: text('request_id').notNull(),
  source: text('source').notNull(),
  ipHash: text('ip_hash'),
}, (t) => [
  primaryKey({ name: 'audit_log_id_at_pk', columns: [t.id, t.at] }),
  unique('audit_log_org_id_id_at_key').on(t.orgId, t.id, t.at),
  index('audit_log_org_id_at_idx').on(t.orgId, t.at.desc()),
  check('audit_log_source_check', sql`${t.source} in ('app', 'panel', 'website', 'webhook', 'worker')`),
])

export const idempotencyKeys = pgTable('idempotency_keys', {
  id: uuid('id').defaultRandom().primaryKey(),
  orgId: uuid('org_id'),
  scope: text('scope').notNull(),
  key: text('key').notNull(),
  requestHash: text('request_hash').notNull(),
  status: idempotencyStatus('status').default('processing').notNull(),
  response: jsonb('response').$type<unknown>(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
}, (t) => [
  unique('idempotency_keys_org_id_id_key').on(t.orgId, t.id),
  unique('idempotency_keys_scope_key_key').on(t.scope, t.key),
  index('idempotency_keys_expires_at_idx').on(t.expiresAt),
  check('idempotency_keys_expires_at_check', sql`${t.expiresAt} > ${t.createdAt}`),
])

// Created by the migration over the site entries in audit_log.
export const siteActivityLog = pgView('site_activity_log', {
  id: uuid('id').notNull(),
  orgId: uuid('org_id').notNull(),
  siteId: uuid('site_id').notNull(),
  profileId: uuid('profile_id'),
  action: text('action').notNull(),
  at: timestamp('at', { withTimezone: true }).notNull(),
}).existing()
