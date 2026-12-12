import type { BillMode, Currency, Group, Installment, MonthData, MonthKey, Row, Section, TrackerState } from './types'
import { INSTALLMENT_ROW, isVirtual } from './types'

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


/** Row labels from your sheet. No amounts here: the page is public, you type them in. */
type SeedBill = [string, BillMode]
const SEED: { section: string; groups: { name: string; currency: Currency; bills: SeedBill[] }[] }[] = [
  {
    section: 'Fixed',
    groups: [
      {
        name: 'Singapore',
        currency: 'SGD',
        bills: [
          ['Singapore Rental', 'fixed'],
          ['CC: DBS SG', 'card'],
          ['CC: CITI', 'card'],
          ['CC: SCB', 'card'],
          ['CC: SCB Insurance', 'monthly'],
          ['GIRO: Tax', 'monthly'],
        ],
      },
      {
        name: 'Philippines',
        currency: 'PHP',
        bills: [
          ['Recurring: Box Hill', 'fixed'],
          ['Recurring: BYD Car', 'fixed'],
          ['Recurring: Shoppee', 'monthly'],
          ['Bills: Helper', 'monthly'],
          ['Bills: BoxHill HelpMate', 'monthly'],
          ['Bills: Boxhill HOA', 'monthly'],
          ['Bills: Boxhill PLDT', 'monthly'],
          ['Bills: Boxhill VECO', 'monthly'],
          ['Allotment: Cebu', 'monthly'],
        ],
      },
    ],
  },
  {
    section: 'Other spending',
    groups: [
      {
        name: 'Singapore',
        currency: 'SGD',
        bills: [
          ['DBS Other Spending', 'monthly'],
          ['HSBC Spending', 'monthly'],
          ['SCB Other Spending', 'monthly'],
        ],
      },
      { name: 'Philippines', currency: 'PHP', bills: [['CC: Metrobank Mastercard', 'monthly']] },
    ],
  },
]

export const emptyMonth = (): MonthData => ({ amounts: {}, paid: {}, adjustment: 0 })

export function initialState(): TrackerState {
  const sections: Section[] = []
  const groups: Group[] = []
  const rows: Row[] = []
  for (const sec of SEED) {
    const sectionId = uid('s')
    sections.push({ id: sectionId, name: sec.section })
    for (const g of sec.groups) {
      const groupId = uid('g')
      groups.push({ id: groupId, name: g.name, currency: g.currency, sectionId })
      for (const [label, mode] of g.bills) rows.push({ id: uid('r'), label, groupId, mode, defaultAmount: 0 })
    }
  }
  return { rate: 44, defaultIncome: 0, sections, groups, rows, months: { [currentKey()]: emptyMonth() }, installments: [] }
}

/** Make sure a month exists. Bills set to "Same every month" fill in from Settings. */
export function ensureMonth(s: TrackerState, key: MonthKey) {
  if (!s.months[key]) s.months[key] = emptyMonth()
}

export const toSgd = (amount: number, cur: Currency, rate: number) =>
  cur === 'SGD' ? amount : rate > 0 ? amount / rate : 0
export const toPhp = (amount: number, cur: Currency, rate: number) => (cur === 'PHP' ? amount : amount * rate)
export const convert = (amount: number, from: Currency, to: Currency, rate: number) =>
  to === 'SGD' ? toSgd(amount, from, rate) : toPhp(amount, from, rate)

export function installmentPayment(inst: Installment, key: MonthKey): number | null {
  const n = monthDiff(inst.start, key)
  return n >= 0 && n < inst.months ? n + 1 : null
}

/** Everything charged in a month in one currency (linked or not) */
export function installmentTotal(s: TrackerState, key: MonthKey, cur: Currency) {
  return s.installments
    .filter((i) => i.currency === cur && installmentPayment(i, key) !== null)
    .reduce((sum, i) => sum + (i.monthly || 0), 0)
}

export const cardRows = (s: TrackerState) => s.rows.filter((r) => r.mode === 'card')
const isLinked = (s: TrackerState, i: Installment) => cardRows(s).some((r) => r.id === i.cardRowId)

export const groupOf = (s: TrackerState, groupId: string) => s.groups.find((g) => g.id === groupId)

/** Installments charged this month on one card bill */
export function cardInstallments(s: TrackerState, key: MonthKey, rowId: string) {
  return s.installments.filter((i) => i.cardRowId === rowId && installmentPayment(i, key) !== null && i.monthly)
}

function unlinkedTotal(s: TrackerState, key: MonthKey, cur: Currency) {
  return s.installments
    .filter((i) => i.currency === cur && !isLinked(s, i) && installmentPayment(i, key) !== null)
    .reduce((sum, i) => sum + (i.monthly || 0), 0)
}

/** The amount typed for this month only, if any */
export const monthOverride = (s: TrackerState, key: MonthKey, rowId: string) => s.months[key]?.amounts[rowId]

export function rowAmount(s: TrackerState, key: MonthKey, rowId: string): number {
  if (rowId === INSTALLMENT_ROW.SGD) return unlinkedTotal(s, key, 'SGD')
  if (rowId === INSTALLMENT_ROW.PHP) return unlinkedTotal(s, key, 'PHP')
  const row = s.rows.find((r) => r.id === rowId)
  if (!row) return 0
  if (row.mode === 'card') {
    const cur = groupOf(s, row.groupId)?.currency ?? 'SGD'
    return cardInstallments(s, key, row.id).reduce((a, i) => a + convert(i.monthly, i.currency, cur, s.rate), 0)
  }
  const own = monthOverride(s, key, rowId)
  if (own !== undefined) return own
  return row.mode === 'fixed' ? row.defaultAmount || 0 : 0
}

/** Bill ids in a group, in order. Unlinked installments sit in the first group of their currency. */
export function groupRowIds(s: TrackerState, key: MonthKey, groupId: string): string[] {
  const g = groupOf(s, groupId)
  const ids = s.rows.filter((r) => r.groupId === groupId).map((r) => r.id)
  if (!g) return ids
  const firstOfCur = orderedGroups(s).find((x) => x.currency === g.currency)
  if (firstOfCur?.id === g.id && unlinkedTotal(s, key, g.currency)) ids.push(INSTALLMENT_ROW[g.currency])
  return ids
}

/** Groups in the order they show: by section, then by their own order */
export function orderedGroups(s: TrackerState) {
  return s.sections.flatMap((sec) => s.groups.filter((g) => g.sectionId === sec.id))
}

export function groupTotals(s: TrackerState, key: MonthKey, groupId: string) {
  const cur = groupOf(s, groupId)?.currency ?? 'SGD'
  const ids = groupRowIds(s, key, groupId)
  const native = ids.reduce((sum, id) => sum + rowAmount(s, key, id), 0)
  const paidNative = ids.filter((id) => s.months[key]?.paid[id]).reduce((sum, id) => sum + rowAmount(s, key, id), 0)
  return {
    native,
    sgd: toSgd(native, cur, s.rate),
    paidSgd: toSgd(paidNative, cur, s.rate),
    count: ids.filter((id) => rowAmount(s, key, id) !== 0).length,
    paidCount: ids.filter((id) => rowAmount(s, key, id) !== 0 && s.months[key]?.paid[id]).length,
  }
}

export const monthIncome = (s: TrackerState, key: MonthKey) => s.months[key]?.income ?? s.defaultIncome

export function monthSummary(s: TrackerState, key: MonthKey) {
  const groups = orderedGroups(s)
  const t = Object.fromEntries(groups.map((g) => [g.id, groupTotals(s, key, g.id)])) as Record<
    string,
    ReturnType<typeof groupTotals>
  >
  const m = s.months[key] ?? emptyMonth()
  const income = monthIncome(s, key)
  const bills = groups.reduce((a, g) => a + t[g.id].sgd, 0)
  const expenses = bills + (m.adjustment || 0)
  const net = income - expenses
  const pct = income ? net / income : 0
  const paid = groups.reduce((a, g) => a + t[g.id].paidSgd, 0)
  const count = groups.reduce((a, g) => a + t[g.id].count, 0)
  const paidCount = groups.reduce((a, g) => a + t[g.id].paidCount, 0)
  return { t, bills, expenses, net, pct, income, paid, count, paidCount }
}

export { isVirtual }
