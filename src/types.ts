export type Currency = 'SGD' | 'PHP'

export type SectionId = 'fixed-sg' | 'fixed-ph' | 'other-sg' | 'other-ph'

export interface Row {
  id: string
  label: string
  section: SectionId
}

/** "YYYY-MM" */
export type MonthKey = string

export interface MonthData {
  amounts: Record<string, number>
  paid: Record<string, boolean>
  income: number
  adjustment: number
  copiedFrom?: MonthKey
}

export interface Installment {
  id: string
  item: string
  card: string
  currency: Currency
  monthly: number
  /** First month that is charged */
  start: MonthKey
  /** Number of monthly payments */
  months: number
}

export interface TrackerState {
  rate: number // 1 SGD = rate PHP
  rows: Row[]
  months: Record<MonthKey, MonthData>
  installments: Installment[]
}

export const SECTION_CURRENCY: Record<SectionId, Currency> = {
  'fixed-sg': 'SGD',
  'fixed-ph': 'PHP',
  'other-sg': 'SGD',
  'other-ph': 'PHP',
}

/** Virtual rows that carry the installment totals into a month */
export const INSTALLMENT_ROW: Record<Currency, string> = {
  SGD: '__inst_sgd',
  PHP: '__inst_php',
}
