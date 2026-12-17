/**
 * Drizzle mirror of traildepot/migrations/main/U1797062400__paysheet_schema.sql.
 * The SQL file is what creates the tables (in TrailBase and in the browser);
 * this file gives typed queries and row types. `db.test.ts` makes
 * sure the two agree.
 */
import { sql } from 'drizzle-orm'
import { index, integer, real, sqliteTable, text, unique } from 'drizzle-orm/sqlite-core'

const flag = (name: string) => integer(name, { mode: 'boolean' }).notNull().default(false)
const currency = (name: string) => text(name, { enum: ['SGD', 'PHP'] }).notNull()

export const settings = sqliteTable('settings', {
  id: integer('id').primaryKey(),
  rate: real('rate').notNull().default(0),
  defaultIncome: integer('default_income').notNull().default(0),
})

export const sections = sqliteTable('sections', {
  id: integer('id').primaryKey(),
  name: text('name').notNull(),
  position: integer('position').notNull().default(0),
  archived: flag('archived'),
})

export const billGroups = sqliteTable(
  'bill_groups',
  {
    id: integer('id').primaryKey(),
    sectionId: integer('section_id')
      .notNull()
      .references(() => sections.id),
    name: text('name').notNull(),
    currency: currency('currency'),
    position: integer('position').notNull().default(0),
    archived: flag('archived'),
  },
  (t) => [index('bill_groups_section').on(t.sectionId)],
)

export const bills = sqliteTable(
  'bills',
  {
    id: integer('id').primaryKey(),
    groupId: integer('group_id')
      .notNull()
      .references(() => billGroups.id),
    label: text('label').notNull(),
    mode: text('mode', { enum: ['monthly', 'fixed', 'card'] }).notNull(),
    defaultAmount: integer('default_amount').notNull().default(0),
    position: integer('position').notNull().default(0),
    archived: flag('archived'),
  },
  (t) => [index('bills_group').on(t.groupId)],
)

export const installments = sqliteTable('installments', {
  id: integer('id').primaryKey(),
  item: text('item').notNull().default(''),
  cardBillId: integer('card_bill_id').references(() => bills.id, { onDelete: 'set null' }),
  currency: currency('currency'),
  monthlyAmount: integer('monthly_amount').notNull().default(0),
  startMonth: text('start_month').notNull(),
  months: integer('months').notNull().default(1),
  position: integer('position').notNull().default(0),
})

export const months = sqliteTable('months', {
  id: integer('id').primaryKey(),
  month: text('month').notNull().unique(),
  income: integer('income').notNull().default(0),
  adjustment: integer('adjustment').notNull().default(0),
  rate: real('rate').notNull().default(0),
  otherSgdPaid: flag('other_sgd_paid'),
  otherPhpPaid: flag('other_php_paid'),
  createdAt: integer('created_at')
    .notNull()
    .default(sql`(unixepoch())`),
})

export const monthBills = sqliteTable(
  'month_bills',
  {
    id: integer('id').primaryKey(),
    monthId: integer('month_id')
      .notNull()
      .references(() => months.id, { onDelete: 'cascade' }),
    billId: integer('bill_id')
      .notNull()
      .references(() => bills.id),
    amount: integer('amount').notNull().default(0),
    currency: currency('currency'),
    paid: flag('paid'),
  },
  (t) => [unique().on(t.monthId, t.billId), index('month_bills_bill').on(t.billId)],
)

/** Tables in the order they can be written without breaking a foreign key. */
export const TABLES = {
  settings,
  sections,
  billGroups,
  bills,
  installments,
  months,
  monthBills,
} as const
export type TableName = keyof typeof TABLES

export type SettingsRow = typeof settings.$inferSelect
export type SectionRow = typeof sections.$inferSelect
export type BillGroupRow = typeof billGroups.$inferSelect
export type BillRow = typeof bills.$inferSelect
export type InstallmentRow = typeof installments.$inferSelect
export type MonthRow = typeof months.$inferSelect
export type MonthBillRow = typeof monthBills.$inferSelect

/** Every row of every table: what a repository loads and saves. */
export interface Snapshot {
  settings: SettingsRow[]
  sections: SectionRow[]
  billGroups: BillGroupRow[]
  bills: BillRow[]
  installments: InstallmentRow[]
  months: MonthRow[]
  monthBills: MonthBillRow[]
}

/** TrailBase record API names (set these up in traildepot/config.textproto). */
export const SQL_NAMES: Record<TableName, string> = {
  settings: 'settings',
  sections: 'sections',
  billGroups: 'bill_groups',
  bills: 'bills',
  installments: 'installments',
  months: 'months',
  monthBills: 'month_bills',
}
