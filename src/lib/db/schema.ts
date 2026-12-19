/**
 * Row shapes for the PocketBase collections created by pb_migrations/.
 * Money is integer cents; ids are the app's numeric uid()s (strings on the server).
 * `migration.test.ts` checks that the migration's fields match FIELDS.
 */
import type { Currency } from '@/types/tracker'

export interface SettingsRow {
  id: number
  rate: number
  defaultIncome: number
  hideTotals: boolean
}

export interface SectionRow {
  id: number
  name: string
  position: number
  archived: boolean
}

export interface BillGroupRow {
  id: number
  sectionId: number
  name: string
  currency: Currency
  position: number
  archived: boolean
}

export interface BillRow {
  id: number
  groupId: number
  label: string
  mode: 'monthly' | 'fixed' | 'card'
  defaultAmount: number
  /** 0 = no due day */
  dueDay: number
  position: number
  archived: boolean
}

export interface InstallmentRow {
  id: number
  item: string
  cardBillId: number | null
  currency: Currency
  monthlyAmount: number
  startMonth: string
  months: number
  position: number
}

export interface MonthRow {
  id: number
  month: string
  income: number
  adjustment: number
  rate: number
  otherSgdPaid: boolean
  otherPhpPaid: boolean
  createdAt: number
}

export interface MonthBillRow {
  id: number
  monthId: number
  billId: number
  amount: number
  currency: Currency
  paid: boolean
}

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
export type TableName = keyof Snapshot

/** PocketBase collection names, parents first: the order writes go in. */
export const COLLECTIONS: Record<TableName, string> = {
  settings: 'settings',
  sections: 'sections',
  billGroups: 'bill_groups',
  bills: 'bills',
  installments: 'installments',
  months: 'months',
  monthBills: 'month_bills',
}

type Fields<R> = { [K in keyof R]: string }

/** Row key → PocketBase field name, for every field of every collection (including id). */
export const FIELDS: { [K in TableName]: Fields<Snapshot[K][number]> } = {
  settings: { id: 'id', rate: 'rate', defaultIncome: 'default_income', hideTotals: 'hide_totals' },
  sections: { id: 'id', name: 'name', position: 'position', archived: 'archived' },
  billGroups: {
    id: 'id',
    sectionId: 'section_id',
    name: 'name',
    currency: 'currency',
    position: 'position',
    archived: 'archived',
  },
  bills: {
    id: 'id',
    groupId: 'group_id',
    label: 'label',
    mode: 'mode',
    defaultAmount: 'default_amount',
    dueDay: 'due_day',
    position: 'position',
    archived: 'archived',
  },
  installments: {
    id: 'id',
    item: 'item',
    cardBillId: 'card_bill_id',
    currency: 'currency',
    monthlyAmount: 'monthly_amount',
    startMonth: 'start_month',
    months: 'months',
    position: 'position',
  },
  months: {
    id: 'id',
    month: 'month',
    income: 'income',
    adjustment: 'adjustment',
    rate: 'rate',
    otherSgdPaid: 'other_sgd_paid',
    otherPhpPaid: 'other_php_paid',
    createdAt: 'created_at',
  },
  monthBills: {
    id: 'id',
    monthId: 'month_id',
    billId: 'bill_id',
    amount: 'amount',
    currency: 'currency',
    paid: 'paid',
  },
}

/**
 * Every collection's relation to `users`. API rules show a user only their own rows; the
 * repository sets it on create. Rows don't carry it, so it isn't in FIELDS.
 */
export const OWNER_FIELD = 'owner'

/** Row keys holding a record id (relations on the server): strings there, numbers here. */
export const ID_KEYS = new Set(['id', 'sectionId', 'groupId', 'cardBillId', 'monthId', 'billId'])
