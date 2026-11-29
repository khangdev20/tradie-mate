import { sql } from 'drizzle-orm'
import { check, integer, pgTable, text, timestamp, unique, uuid } from 'drizzle-orm/pg-core'
import { organisations } from './teams'

export const jobTypes = pgTable('job_types', {
  id: uuid('id').defaultRandom().primaryKey(),
  orgId: uuid('org_id').notNull().references(() => organisations.id),
  name: text('name').notNull(),
  repeatEveryDays: integer('repeat_every_days'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
}, (t) => [
  unique('job_types_org_id_id_key').on(t.orgId, t.id),
  unique('job_types_org_id_name_key').on(t.orgId, t.name),
  check('job_types_repeat_every_days_check', sql`${t.repeatEveryDays} > 0`),
])
