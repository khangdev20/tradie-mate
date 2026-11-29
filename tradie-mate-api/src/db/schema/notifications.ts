import {
  pgTable, uuid, text, boolean,
  timestamp, json, index, unique, foreignKey,
  varchar,
} from 'drizzle-orm/pg-core'
import { sql } from 'drizzle-orm'
import { tradies } from './tradies'
import { notificationTypeEnum } from './enums'
import { organisations } from './teams'

export const fcmTokens = pgTable('fcm_tokens', {
  id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
  tradieId: uuid('tradie_id').notNull().references(() => tradies.id, { onDelete: 'cascade' }),
  token: text('token').notNull(),
  platform: varchar('platform', { length: 20 }),
  deviceId: varchar('device_id', { length: 120 }),
  createdAt: timestamp('created_at', { withTimezone: true }).default(sql`now()`).notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).default(sql`now()`).notNull(),
}, (table) => [
  unique('fcm_tokens_tradie_token_unique').on(table.tradieId, table.token),
  index('fcm_tokens_tradie_idx').on(table.tradieId),
])

export const notifications = pgTable('notifications', {
  id:       uuid('id').primaryKey().default(sql`gen_random_uuid()`),
  tradieId: uuid('tradie_id').notNull().references(() => tradies.id),

  type:    notificationTypeEnum('type').notNull(),
  title:   text('title').notNull(),
  body:    text('body').notNull(),
  data:    json('data'),           // { job_id, invoice_id, ... }

  isRead:      boolean('is_read').default(false).notNull(),
  readAt:      timestamp('read_at', { withTimezone: true }),

  fcmMessageId: text('fcm_message_id'),
  sentAt:       timestamp('sent_at', { withTimezone: true }),
  deliveredAt:  timestamp('delivered_at', { withTimezone: true }),

  // Quick actions in notification
  actions: json('actions'),       // [{ label: "Accept", action: "accept_job" }]

  createdAt: timestamp('created_at', { withTimezone: true }).default(sql`now()`).notNull(),
  orgId: uuid('org_id'),
}, (table) => [
  unique('notifications_org_id_id_key').on(table.orgId, table.id),
  index('notifications_org_id_created_at_idx').on(table.orgId, table.createdAt),
  foreignKey({ name: 'notifications_organisations_fk', columns: [table.orgId], foreignColumns: [organisations.id] }),
  index('notifications_tradie_read_idx').on(table.tradieId, table.isRead),
  index('notifications_tradie_created_idx').on(table.tradieId, table.createdAt),
])
