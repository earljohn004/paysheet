export type Currency = 'SGD' | 'PHP'

/** How a bill gets its amount each month */
export type BillMode = 'monthly' | 'fixed' | 'card'

/** Top level heading, like "Fixed" or "Other spending" */
export interface Section {
  id: string
  name: string
}

/** A box of bills in one currency, like "Singapore" or "Philippines" */
export interface Group {
  id: string
  name: string
  currency: Currency
  sectionId: string
}

export interface Row {
  id: string
  label: string
  groupId: string
  mode: BillMode
  /** Used for every month when mode is "fixed", unless a month has its own amount */
  defaultAmount: number
}

/** "YYYY-MM" */
export type MonthKey = string

export interface MonthData {
  /** Amounts typed for this month only */
  amounts: Record<string, number>
  paid: Record<string, boolean>
  /** Income typed for this month only; falls back to the default income */
  income?: number
  adjustment: number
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
  rate: number // 1 SGD = rate PHP
  defaultIncome: number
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
