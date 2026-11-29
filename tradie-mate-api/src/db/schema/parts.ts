import {
  pgTable, uuid, text, integer,
  boolean, index, unique, foreignKey,
} from 'drizzle-orm/pg-core'
import { sql } from 'drizzle-orm'
import { tradeTypeEnum } from './enums'
import { organisations } from './teams'

export const partsLibraryItems = pgTable('parts_library_items', {
  id:               uuid('id').primaryKey().default(sql`gen_random_uuid()`),
  tradeType:        tradeTypeEnum('trade_type').notNull(),
  name:             text('name').notNull(),
  description:      text('description'),
  defaultPriceCents: integer('default_price_cents'),
  unit:             text('unit').default('item').notNull(),
  isActive:         boolean('is_active').default(true).notNull(),
  sortOrder:        integer('sort_order').default(0).notNull(),
  orgId: uuid('org_id'),
}, (table) => [
  unique('parts_library_items_org_id_id_key').on(table.orgId, table.id),
  index('parts_library_items_org_id_trade_type_is_active_sort_order_idx').on(table.orgId, table.tradeType, table.isActive, table.sortOrder),
  foreignKey({ name: 'parts_library_items_organisations_fk', columns: [table.orgId], foreignColumns: [organisations.id] }),
  index('parts_trade_active_idx').on(table.tradeType, table.isActive),
])
