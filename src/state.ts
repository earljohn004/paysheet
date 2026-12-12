import type { Currency, Installment, MonthData, MonthKey, Row, SectionId, TrackerState } from './types'
import { INSTALLMENT_ROW, SECTION_CURRENCY } from './types'

let counter = 0
export const uid = (p = 'id') => `${p}_${Date.now().toString(36)}_${(counter++).toString(36)}`

export const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
]

export const toKey = (year: number, month0: number): MonthKey => `${year}-${String(month0 + 1).padStart(2, '0')}`
export const fromKey = (k: MonthKey) => {
  const [y, m] = k.split('-').map(Number)
  return { year: y, month0: m - 1 }
}
export const keyLabel = (k: MonthKey) => {
  const { year, month0 } = fromKey(k)
  return `${MONTH_NAMES[month0]} ${year}`
}
export const shortLabel = (k: MonthKey) => {
  const { year, month0 } = fromKey(k)
  return `${MONTH_NAMES[month0].slice(0, 3)} ${year}`
}
export const addMonths = (k: MonthKey, n: number): MonthKey => {
  const { year, month0 } = fromKey(k)
  const total = year * 12 + month0 + n
  return toKey(Math.floor(total / 12), ((total % 12) + 12) % 12)
}
export const monthDiff = (a: MonthKey, b: MonthKey) => {
  const x = fromKey(a)
  const y = fromKey(b)
  return (y.year - x.year) * 12 + (y.month0 - x.month0)
}
export const currentKey = () => {
  const d = new Date()
  return toKey(d.getFullYear(), d.getMonth())
}

const SEED: Record<SectionId, string[]> = {
  'fixed-sg': ['Singapore Rental', 'CC: DBS SG', 'CC: CITI', 'CC: SCB', 'CC: SCB Insurance', 'GIRO: Tax'],
  'fixed-ph': [
    'Recurring: Box Hill',
    'Recurring: BYD Car',
    'Recurring: Shoppee',
    'Bills: Helper',
    'Bills: BoxHill HelpMate',
    'Bills: Boxhill HOA',
    'Bills: Boxhill PLDT',
    'Bills: Boxhill VECO',
    'Allotment: Cebu',
  ],
  'other-sg': ['DBS Other Spending', 'HSBC Spending', 'SCB Other Spending'],
  'other-ph': ['CC: Metrobank Mastercard'],
}

export const emptyMonth = (): MonthData => ({ amounts: {}, paid: {}, income: 0, adjustment: 0 })

/** Amounts are intentionally empty: you type them in, and they reset on refresh. */
export function initialState(): TrackerState {
  const rows: Row[] = (Object.keys(SEED) as SectionId[]).flatMap((section) =>
    SEED[section].map((label) => ({ id: uid('r'), label, section })),
  )
  return { rate: 44, rows, months: { [currentKey()]: emptyMonth() }, installments: [] }
}

/**
 * Make sure a month exists. A new month copies the bill amounts and income from the nearest
 * earlier month that has data (like copying a column in a sheet), with everything set to pending.
 */
export function ensureMonth(s: TrackerState, key: MonthKey) {
  if (s.months[key]) return
  const earlier = Object.keys(s.months)
    .filter((k) => k < key)
    .sort()
    .pop()
  const src = earlier ? s.months[earlier] : undefined
  s.months[key] = src
    ? { amounts: { ...src.amounts }, paid: {}, income: src.income, adjustment: 0, copiedFrom: earlier }
    : emptyMonth()
}

export const toSgd = (amount: number, cur: Currency, rate: number) =>
  cur === 'SGD' ? amount : rate > 0 ? amount / rate : 0
export const toPhp = (amount: number, cur: Currency, rate: number) => (cur === 'PHP' ? amount : amount * rate)

export function installmentPayment(inst: Installment, key: MonthKey): number | null {
  const n = monthDiff(inst.start, key)
  return n >= 0 && n < inst.months ? n + 1 : null
}

export function installmentTotal(s: TrackerState, key: MonthKey, cur: Currency) {
  return s.installments
    .filter((i) => i.currency === cur && installmentPayment(i, key) !== null)
    .reduce((sum, i) => sum + (i.monthly || 0), 0)
}

export function rowAmount(s: TrackerState, key: MonthKey, rowId: string): number {
  if (rowId === INSTALLMENT_ROW.SGD) return installmentTotal(s, key, 'SGD')
  if (rowId === INSTALLMENT_ROW.PHP) return installmentTotal(s, key, 'PHP')
  return s.months[key]?.amounts[rowId] ?? 0
}

/** Row ids in a section; the installment line sits in the fixed sections when it has an amount. */
export function sectionRowIds(s: TrackerState, key: MonthKey, section: SectionId): string[] {
  const ids = s.rows.filter((r) => r.section === section).map((r) => r.id)
  if (section === 'fixed-sg' && installmentTotal(s, key, 'SGD')) ids.push(INSTALLMENT_ROW.SGD)
  if (section === 'fixed-ph' && installmentTotal(s, key, 'PHP')) ids.push(INSTALLMENT_ROW.PHP)
  return ids
}

export function sectionTotals(s: TrackerState, key: MonthKey, section: SectionId) {
  const cur = SECTION_CURRENCY[section]
  const ids = sectionRowIds(s, key, section)
  const native = ids.reduce((sum, id) => sum + rowAmount(s, key, id), 0)
  const paidNative = ids
    .filter((id) => s.months[key]?.paid[id])
    .reduce((sum, id) => sum + rowAmount(s, key, id), 0)
  return {
    native,
    sgd: toSgd(native, cur, s.rate),
    paidSgd: toSgd(paidNative, cur, s.rate),
    count: ids.filter((id) => rowAmount(s, key, id) !== 0).length,
    paidCount: ids.filter((id) => rowAmount(s, key, id) !== 0 && s.months[key]?.paid[id]).length,
  }
}

const ALL_SECTIONS: SectionId[] = ['fixed-sg', 'fixed-ph', 'other-sg', 'other-ph']

export function monthSummary(s: TrackerState, key: MonthKey) {
  const t = Object.fromEntries(ALL_SECTIONS.map((sec) => [sec, sectionTotals(s, key, sec)])) as Record<
    SectionId,
    ReturnType<typeof sectionTotals>
  >
  const m = s.months[key] ?? emptyMonth()
  const fixed = t['fixed-sg'].sgd + t['fixed-ph'].sgd
  const other = t['other-sg'].sgd + t['other-ph'].sgd
  const bills = fixed + other
  const expenses = bills + (m.adjustment || 0)
  const net = (m.income || 0) - expenses
  const pct = m.income ? net / m.income : 0
  const paid = ALL_SECTIONS.reduce((a, sec) => a + t[sec].paidSgd, 0)
  const count = ALL_SECTIONS.reduce((a, sec) => a + t[sec].count, 0)
  const paidCount = ALL_SECTIONS.reduce((a, sec) => a + t[sec].paidCount, 0)
  return { t, fixed, other, bills, expenses, net, pct, income: m.income, paid, count, paidCount }
}
