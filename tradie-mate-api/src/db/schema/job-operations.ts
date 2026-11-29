import { sql } from 'drizzle-orm'
import { boolean, check, date, foreignKey, index, pgEnum, pgTable, text, timestamp, unique, uuid } from 'drizzle-orm/pg-core'
import { customers } from './customers'
import { jobs } from './jobs'
import { jobTypes } from './job-types'
import { profiles } from './profiles'
import { organisations } from './teams'

export const jobTimeKind = pgEnum('job_time_kind', ['driving', 'on_site'])
export const jobMediaKind = pgEnum('job_media_kind', ['before', 'after', 'receipt'])

export const jobTimeEntries = pgTable('job_time_entries', {
  id: uuid('id').defaultRandom().primaryKey(),
  orgId: uuid('org_id').notNull().references(() => organisations.id),
  jobId: uuid('job_id').notNull(),
  profileId: uuid('profile_id').notNull(),
  kind: jobTimeKind('kind').notNull(),
  startedAt: timestamp('started_at', { withTimezone: true }).notNull(),
  endedAt: timestamp('ended_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
}, (t) => [
  unique('job_time_entries_org_id_id_key').on(t.orgId, t.id),
  index('job_time_entries_org_id_job_id_started_at_idx').on(t.orgId, t.jobId, t.startedAt),
  foreignKey({ name: 'job_time_entries_job_fk', columns: [t.orgId, t.jobId], foreignColumns: [jobs.orgId, jobs.id] }),
  foreignKey({ name: 'job_time_entries_profile_fk', columns: [t.orgId, t.profileId], foreignColumns: [profiles.orgId, profiles.id] }),
  check('job_time_entries_ended_at_check', sql`${t.endedAt} >= ${t.startedAt}`),
])

export const jobMedia = pgTable('job_media', {
  id: uuid('id').defaultRandom().primaryKey(),
  orgId: uuid('org_id').notNull().references(() => organisations.id),
  jobId: uuid('job_id').notNull(),
  fileKey: text('file_key').notNull(),
  kind: jobMediaKind('kind').notNull(),
  showOnSite: boolean('show_on_site').default(false).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
}, (t) => [
  unique('job_media_org_id_id_key').on(t.orgId, t.id),
  index('job_media_org_id_job_id_idx').on(t.orgId, t.jobId),
  foreignKey({ name: 'job_media_job_fk', columns: [t.orgId, t.jobId], foreignColumns: [jobs.orgId, jobs.id] }).onDelete('cascade'),
])

export const serviceReminders = pgTable('service_reminders', {
  id: uuid('id').defaultRandom().primaryKey(),
  orgId: uuid('org_id').notNull().references(() => organisations.id),
  customerId: uuid('customer_id').notNull(),
  jobTypeId: uuid('job_type_id').notNull(),
  dueOn: date('due_on').notNull(),
  sentAt: timestamp('sent_at', { withTimezone: true }),
  bookedJobId: uuid('booked_job_id'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
}, (t) => [
  unique('service_reminders_org_id_id_key').on(t.orgId, t.id),
  index('service_reminders_org_id_due_on_idx').on(t.orgId, t.dueOn),
  foreignKey({ name: 'service_reminders_customer_fk', columns: [t.orgId, t.customerId], foreignColumns: [customers.orgId, customers.id] }),
  foreignKey({ name: 'service_reminders_job_type_fk', columns: [t.orgId, t.jobTypeId], foreignColumns: [jobTypes.orgId, jobTypes.id] }),
  foreignKey({ name: 'service_reminders_booked_job_fk', columns: [t.orgId, t.bookedJobId], foreignColumns: [jobs.orgId, jobs.id] }),
])
