export type Currency = 'SGD' | 'PHP'

/** How a bill gets its amount each month */
export type BillMode = 'monthly' | 'fixed' | 'card'

/** Top level heading, like "Fixed" or "Other spending" */
export interface Section {
  id: string
  name: string
  /** Removed in Settings but still used by past months */
  archived?: boolean
}

/** A box of bills in one currency, like "Singapore" or "Philippines" */
export interface Group {
  id: string
  name: string
  currency: Currency
  sectionId: string
  archived?: boolean
}

export interface Row {
  id: string
  label: string
  groupId: string
  mode: BillMode
  /** Copied into each new month when mode is "fixed" */
  defaultAmount: number
  /** Day of the month the bill is due (1-31); absent = no due day */
  dueDay?: number
  archived?: boolean
}

/** "YYYY-MM" */
export type MonthKey = string

/** One bill's own amount and paid mark in one month */
export interface MonthBill {
  id: string
  amount: number
  /** Currency the amount was entered in */
  currency: Currency
  paid: boolean
}

/** A month entry. Created once (on confirm), then edited on its own. */
export interface MonthData {
  id: string
  /** By bill (row) id. Only bills listed here show in this month. */
  bills: Record<string, MonthBill>
  income: number
  adjustment: number
  /** 1 SGD in PHP for this month */
  rate: number
  /** Paid marks for installments that have no card */
  otherPaid: Record<Currency, boolean>
  createdAt: number
}

export interface Installment {
  id: string
  item: string
  /** The card bill this installment adds to ("" = not linked) */
  cardRowId: string
  currency: Currency
  monthly: number
  /** First month that is charged */
  start: MonthKey
  /** Number of monthly payments */
  months: number
}

export interface TrackerState {
  /** Id of this user's settings row */
  settingsId: string
  /** 1 SGD in PHP, copied into new months */
  rate: number
  defaultIncome: number
  /** Mask Net, Income and Expenses on the Bills page */
  hideTotals: boolean
  sections: Section[]
  groups: Group[]
  rows: Row[]
  months: Record<MonthKey, MonthData>
  installments: Installment[]
}

/** Virtual rows that carry installments not linked to a card */
export const INSTALLMENT_ROW: Record<Currency, string> = {
  SGD: '__inst_sgd',
  PHP: '__inst_php',
}
export const isVirtual = (id: string) => id === INSTALLMENT_ROW.SGD || id === INSTALLMENT_ROW.PHP

/** Every state change goes through this: the draft is a clone, mutate it freely. */
export type Update = (fn: (d: TrackerState) => void) => void
