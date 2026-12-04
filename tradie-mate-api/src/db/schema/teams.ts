import {
  pgTable, uuid, text, boolean, timestamp,
  varchar, pgEnum, index, unique, uniqueIndex, integer, foreignKey, check,
} from 'drizzle-orm/pg-core'
import { sql } from 'drizzle-orm'
import { tradies } from './tradies'

export const teamRoleEnum = pgEnum('team_role', ['OWNER', 'ADMIN', 'MEMBER'])
export const inviteStatusEnum = pgEnum('invite_status', ['PENDING', 'ACCEPTED', 'DECLINED', 'EXPIRED'])

export const organisationKind = pgEnum('organisation_kind', ['personal', 'business'])

export const organisations = pgTable('organisations', {
  id:              uuid('id').primaryKey().default(sql`gen_random_uuid()`),
  ownerId:         uuid('owner_id').notNull(),
  name:            text('name').notNull(),
  stripeSubscriptionId: varchar('stripe_subscription_id', { length: 255 }),
  maxMembers:      text('max_members').default('5').notNull(),
  isActive:        boolean('is_active').default(true).notNull(),
  createdAt:       timestamp('created_at', { withTimezone: true }).default(sql`now()`).notNull(),
  updatedAt:       timestamp('updated_at', { withTimezone: true }).default(sql`now()`).notNull(),
  kind:            organisationKind('kind'),
  timezone:        text('timezone').default('Australia/Brisbane'),
  abn:             text('abn'),
  publicPhone: text('public_phone'),
  publicAddress: text('public_address'),
  storefrontEpoch: integer('storefront_epoch').notNull().default(0),
  showPublicAbn: boolean('show_public_abn').notNull().default(false),
  gstRegistered:   boolean('gst_registered').default(false),
  seatLimit:       integer('seat_limit'),
}, (table) => [
  index('groups_owner_idx').on(table.ownerId),
  uniqueIndex('organisations_personal_owner_key').on(table.ownerId).where(sql`${table.kind} = 'personal'`),
  check('organisations_abn_check', sql`${table.abn} ~ '^[0-9]{11}$'`),
  foreignKey({
    name: 'tradie_groups_owner_id_tradies_id_fk',
    columns: [table.ownerId],
    foreignColumns: [tradies.id],
  }),
])

// Compatibility export for the existing application.
export const tradieGroups = organisations

export const legacyTeamOrganisation = sql`${organisations.kind} IS DISTINCT FROM 'personal'`

// Members of a group
export const tradieGroupMembers = pgTable('tradie_group_members', {
  id:      uuid('id').primaryKey().default(sql`gen_random_uuid()`),
  groupId: uuid('group_id').notNull(),
  tradieId: uuid('tradie_id').notNull().references(() => tradies.id, { onDelete: 'cascade' }),
  role:    teamRoleEnum('role').default('MEMBER').notNull(),
  joinedAt: timestamp('joined_at', { withTimezone: true }).default(sql`now()`).notNull(),
}, (table) => [
  foreignKey({
    name: 'tradie_group_members_group_id_tradie_groups_id_fk',
    columns: [table.groupId],
    foreignColumns: [organisations.id],
  }).onDelete('cascade'),
  unique('group_member_unique').on(table.groupId, table.tradieId),
  index('group_members_group_idx').on(table.groupId),
  index('group_members_tradie_idx').on(table.tradieId),
])

// Pending invitations
export const groupInvitations = pgTable('group_invitations', {
  id:      uuid('id').primaryKey().default(sql`gen_random_uuid()`),
  groupId: uuid('group_id').notNull(),
  invitedBy: uuid('invited_by').notNull().references(() => tradies.id),
  phone:   varchar('phone', { length: 20 }),
  email:   varchar('email', { length: 255 }),
  status:  inviteStatusEnum('status').default('PENDING').notNull(),
  token:   varchar('token', { length: 64 }).notNull().unique(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).default(sql`now()`).notNull(),
}, (table) => [
  foreignKey({
    name: 'group_invitations_group_id_tradie_groups_id_fk',
    columns: [table.groupId],
    foreignColumns: [organisations.id],
  }).onDelete('cascade'),
  index('invites_group_idx').on(table.groupId),
  index('invites_token_idx').on(table.token),
])
