export type Currency = 'SGD' | 'PHP'

export type SectionId = 'fixed-sg' | 'fixed-ph' | 'other-sg' | 'other-ph'

export interface Row {
  id: string
  label: string
  section: SectionId
}

export interface Month {
  id: string
  /** 0-11 */
  month: number
  year: number
}

export interface Installment {
  id: string
  item: string
  card: string
  currency: Currency
  monthly: number
  /** Month id of the first payment */
  startMonthId: string
  /** Number of monthly payments */
  months: number
}

/** Values keyed by month id, then row id */
export type Grid<T> = Record<string, Record<string, T>>

export interface MonthMeta {
  income: number
  adjustment: number
}

export interface TrackerState {
  rate: number // 1 SGD = rate PHP
  months: Month[]
  rows: Row[]
  amounts: Grid<number>
  paid: Grid<boolean>
  meta: Record<string, MonthMeta>
  installments: Installment[]
}

export const SECTION_CURRENCY: Record<SectionId, Currency> = {
  'fixed-sg': 'SGD',
  'fixed-ph': 'PHP',
  'other-sg': 'SGD',
  'other-ph': 'PHP',
}

/** Virtual rows that carry the installment totals into the main page */
export const INSTALLMENT_ROW: Record<Currency, string> = {
  SGD: '__inst_sgd',
  PHP: '__inst_php',
}
