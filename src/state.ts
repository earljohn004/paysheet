import type { Currency, Installment, Month, Row, SectionId, TrackerState } from './types'
import { INSTALLMENT_ROW, SECTION_CURRENCY } from './types'

let counter = 0
export const uid = (p = 'id') => `${p}_${Date.now().toString(36)}_${(counter++).toString(36)}`

export const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
]

export const monthLabel = (m: Month) => `${MONTH_NAMES[m.month]} ${m.year}`

export function nextMonth(m: Month): Month {
  const month = (m.month + 1) % 12
  const year = m.month === 11 ? m.year + 1 : m.year
  return { id: uid('m'), month, year }
}

const SEED: Record<SectionId, string[]> = {
  'fixed-sg': [
    'Singapore Rental',
    'CC: DBS SG',
    'CC: CITI',
    'CC: SCB',
    'CC: SCB Insurance',
    'GIRO: Tax',
  ],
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

/** Amounts are intentionally empty: you type them in, and they reset on refresh. */
export function initialState(): TrackerState {
  const now = new Date()
  const prev = new Date(now.getFullYear(), now.getMonth() - 1, 1)
  const m1: Month = { id: uid('m'), month: prev.getMonth(), year: prev.getFullYear() }
  const m2: Month = { id: uid('m'), month: now.getMonth(), year: now.getFullYear() }
  const rows: Row[] = (Object.keys(SEED) as SectionId[]).flatMap((section) =>
    SEED[section].map((label) => ({ id: uid('r'), label, section })),
  )
  return {
    rate: 44,
    months: [m1, m2],
    rows,
    amounts: { [m1.id]: {}, [m2.id]: {} },
    paid: { [m1.id]: {}, [m2.id]: {} },
    meta: { [m1.id]: { income: 0, adjustment: 0 }, [m2.id]: { income: 0, adjustment: 0 } },
    installments: [],
  }
}

export const toSgd = (amount: number, cur: Currency, rate: number) =>
  cur === 'SGD' ? amount : rate > 0 ? amount / rate : 0
export const toPhp = (amount: number, cur: Currency, rate: number) =>
  cur === 'PHP' ? amount : amount * rate

export function installmentActive(inst: Installment, months: Month[], monthId: string) {
  const start = months.findIndex((m) => m.id === inst.startMonthId)
  const idx = months.findIndex((m) => m.id === monthId)
  if (start < 0 || idx < 0) return false
  return idx >= start && idx < start + Math.max(0, inst.months)
}

export function installmentTotal(s: TrackerState, monthId: string, cur: Currency) {
  return s.installments
    .filter((i) => i.currency === cur && installmentActive(i, s.months, monthId))
    .reduce((sum, i) => sum + (i.monthly || 0), 0)
}

/** The amount of a row in its own section currency, including the installment rows. */
export function rowAmount(s: TrackerState, monthId: string, rowId: string): number {
  if (rowId === INSTALLMENT_ROW.SGD) return installmentTotal(s, monthId, 'SGD')
  if (rowId === INSTALLMENT_ROW.PHP) return installmentTotal(s, monthId, 'PHP')
  return s.amounts[monthId]?.[rowId] ?? 0
}

/** Row ids shown in a section, with the installment line placed in the fixed sections. */
export function sectionRowIds(s: TrackerState, section: SectionId): string[] {
  const ids = s.rows.filter((r) => r.section === section).map((r) => r.id)
  if (section === 'fixed-sg') ids.push(INSTALLMENT_ROW.SGD)
  if (section === 'fixed-ph') ids.push(INSTALLMENT_ROW.PHP)
  return ids
}

export function sectionTotal(s: TrackerState, monthId: string, section: SectionId) {
  const cur = SECTION_CURRENCY[section]
  const native = sectionRowIds(s, section).reduce((sum, id) => sum + rowAmount(s, monthId, id), 0)
  return { native, sgd: toSgd(native, cur, s.rate), php: toPhp(native, cur, s.rate) }
}

export function monthSummary(s: TrackerState, monthId: string) {
  const fixedSg = sectionTotal(s, monthId, 'fixed-sg')
  const fixedPh = sectionTotal(s, monthId, 'fixed-ph')
  const otherSg = sectionTotal(s, monthId, 'other-sg')
  const otherPh = sectionTotal(s, monthId, 'other-ph')
  const fixed = fixedSg.sgd + fixedPh.sgd
  const other = otherSg.sgd + otherPh.sgd
  const meta = s.meta[monthId] ?? { income: 0, adjustment: 0 }
  const expenses = fixed + other + (meta.adjustment || 0)
  const net = (meta.income || 0) - expenses
  const pct = meta.income ? net / meta.income : 0
  // Pending = rows not yet marked paid
  const pending = (Object.keys(SECTION_CURRENCY) as SectionId[]).reduce((sum, sec) => {
    const cur = SECTION_CURRENCY[sec]
    return (
      sum +
      sectionRowIds(s, sec)
        .filter((id) => !s.paid[monthId]?.[id])
        .reduce((a, id) => a + toSgd(rowAmount(s, monthId, id), cur, s.rate), 0)
    )
  }, 0)
  return { fixedSg, fixedPh, otherSg, otherPh, fixed, other, expenses, net, pct, income: meta.income, pending }
}
