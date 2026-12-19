import type { BillMode, Currency, Group, Installment, MonthData, MonthKey, Row, Section, TrackerState } from '@/types/tracker'
import { INSTALLMENT_ROW, isVirtual } from '@/types/tracker'

/**
 * New record id: a whole number that grows with time (ms x 1024 + a little randomness).
 * Made here, not by the database, so a record can be saved anywhere (browser or TrailBase)
 * without renumbering. Kept as a string in the app, a number in the database.
 */
let lastId = 0
export const uid = (_prefix?: string) => {
  const next = Date.now() * 1024 + Math.floor(Math.random() * 1024)
  lastId = Math.max(next, lastId + 1)
  return String(lastId)
}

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

export type DueTone = '' | 'soon' | 'late'

/** "Due 6th · in 3 days" for a bill's due day; countdown only in today's month and while unpaid. */
export function dueLabel(dueDay: number | undefined, month: MonthKey, today: Date, paid: boolean): { text: string; tone: DueTone } {
  if (!dueDay) return { text: '', tone: '' }
  const { year, month0 } = fromKey(month)
  const day = Math.min(dueDay, new Date(year, month0 + 1, 0).getDate())
  const v = day % 100
  const ord = `${day}${v >= 11 && v <= 13 ? 'th' : (['th', 'st', 'nd', 'rd'][day % 10] ?? 'th')}`
  const base = `Due ${ord}`
  if (paid || month !== toKey(today.getFullYear(), today.getMonth())) return { text: base, tone: '' }
  // Date.UTC on calendar fields ignores time of day and DST.
  const diff = (Date.UTC(year, month0, day) - Date.UTC(today.getFullYear(), today.getMonth(), today.getDate())) / 86_400_000
  const tone: DueTone = diff < 0 ? 'late' : diff <= 3 ? 'soon' : ''
  if (diff > 1) return { text: `${base} · in ${diff} days`, tone }
  if (diff === 1) return { text: `${base} · tomorrow`, tone }
  if (diff === 0) return { text: `${base} · today`, tone }
  return { text: `${base} · overdue ${-diff} day${diff === -1 ? '' : 's'}`, tone }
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
  return { settingsId: uid(), rate: 44, defaultIncome: 0, hideTotals: false, sections, groups, rows, months: {}, installments: [] }
}

/* ---------------- What is still in use ---------------- */

export const activeSections = (s: TrackerState) => s.sections.filter((x) => !x.archived)
export const activeGroups = (s: TrackerState) => orderedGroups(s).filter((g) => !g.archived)
export const activeRows = (s: TrackerState) => s.rows.filter((r) => !r.archived)
export const groupOf = (s: TrackerState, groupId: string) => s.groups.find((g) => g.id === groupId)
export const groupCurrency = (s: TrackerState, groupId: string): Currency => groupOf(s, groupId)?.currency ?? 'SGD'

/** Groups in the order they show: by section, then by their own order */
export function orderedGroups(s: TrackerState) {
  return s.sections.flatMap((sec) => s.groups.filter((g) => g.sectionId === sec.id))
}

/* ---------------- Month entries ---------------- */

/** Months from this one on still follow Settings; earlier months are history. */
export const isOpenMonth = (key: MonthKey) => key >= currentKey()

export const hasMonth = (s: TrackerState, key: MonthKey) => !!s.months[key]

/** The amount a bill starts with in a new month */
const startAmount = (r: Row) => (r.mode === 'fixed' ? r.defaultAmount || 0 : 0)

/**
 * Create the entry for a month. It copies every bill in Settings, with
 * "Same every month" amounts, the default income and the rate, so later
 * changes in Settings don't rewrite this month's history.
 */
export function createMonth(d: TrackerState, key: MonthKey) {
  if (d.months[key]) return
  const bills: MonthData['bills'] = {}
  for (const r of activeRows(d)) {
    bills[r.id] = { id: uid(), amount: startAmount(r), currency: groupCurrency(d, r.groupId), paid: false }
  }
  d.months[key] = {
    id: uid(),
    bills,
    income: d.defaultIncome,
    adjustment: 0,
    rate: d.rate,
    otherPaid: { SGD: false, PHP: false },
    createdAt: Math.floor(Date.now() / 1000),
  }
}

/**
 * After any change, bring this month and later months in line with Settings:
 * new bills are added, removed bills leave (unless already paid), a moved bill
 * takes its new group's currency, and amounts, income and rate that still match
 * the old Settings value take the new one. Earlier months are left alone.
 */
export function syncOpenMonths(prev: TrackerState, d: TrackerState) {
  const prevRows = new Map(prev.rows.map((r) => [r.id, r]))
  for (const [key, m] of Object.entries(d.months)) {
    if (!isOpenMonth(key)) continue
    if (d.defaultIncome !== prev.defaultIncome && m.income === prev.defaultIncome) m.income = d.defaultIncome
    if (d.rate !== prev.rate && m.rate === prev.rate) m.rate = d.rate
    for (const r of d.rows) {
      const mb = m.bills[r.id]
      if (r.archived) {
        if (mb && !mb.paid) delete m.bills[r.id]
        continue
      }
      const cur = groupCurrency(d, r.groupId)
      if (!mb) {
        m.bills[r.id] = { id: uid(), amount: startAmount(r), currency: cur, paid: false }
        continue
      }
      if (mb.currency !== cur) {
        mb.amount = Math.round(convert(mb.amount, mb.currency, cur, m.rate) * 100) / 100
        mb.currency = cur
      }
      const old = prevRows.get(r.id)
      if (old && r.mode === 'fixed' && mb.amount === startAmount(old) && startAmount(old) !== startAmount(r)) {
        mb.amount = startAmount(r)
      }
    }
    for (const id of Object.keys(m.bills)) if (!d.rows.some((r) => r.id === id)) delete m.bills[id]
  }
}

/** Bill ids that past months still use */
const usedInHistory = (s: TrackerState, rowId: string) =>
  Object.entries(s.months).some(([k, m]) => m.bills[rowId] && (!isOpenMonth(k) || m.bills[rowId].paid))

/** Remove a bill from Settings. If history uses it, it is archived instead. */
export function removeBill(d: TrackerState, rowId: string) {
  const r = d.rows.find((x) => x.id === rowId)
  if (!r) return
  if (usedInHistory(d, rowId)) r.archived = true
  else {
    d.rows = d.rows.filter((x) => x.id !== rowId)
    for (const m of Object.values(d.months)) delete m.bills[rowId]
    for (const i of d.installments) if (i.cardRowId === rowId) i.cardRowId = ''
  }
}

export function removeGroup(d: TrackerState, groupId: string) {
  const g = d.groups.find((x) => x.id === groupId)
  if (!g) return
  if (d.rows.some((r) => r.groupId === groupId)) g.archived = true
  else d.groups = d.groups.filter((x) => x.id !== groupId)
}

export function removeSection(d: TrackerState, sectionId: string) {
  const sec = d.sections.find((x) => x.id === sectionId)
  if (!sec) return
  if (d.groups.some((g) => g.sectionId === sectionId)) sec.archived = true
  else d.sections = d.sections.filter((x) => x.id !== sectionId)
}

/* ---------------- Money ---------------- */

export const toSgd = (amount: number, cur: Currency, rate: number) =>
  cur === 'SGD' ? amount : rate > 0 ? amount / rate : 0
export const toPhp = (amount: number, cur: Currency, rate: number) => (cur === 'PHP' ? amount : amount * rate)
export const convert = (amount: number, from: Currency, to: Currency, rate: number) =>
  to === 'SGD' ? toSgd(amount, from, rate) : toPhp(amount, from, rate)

/** The rate for a month: its own once created, otherwise the Settings rate */
export const monthRate = (s: TrackerState, key: MonthKey) => s.months[key]?.rate ?? s.rate

/** Manual rate edit. With a month: sets that month's rate, and the Settings rate too while the month is open (or has no entry). Without: sets the Settings rate. */
export function setRate(d: TrackerState, key: MonthKey | undefined, rate: number) {
  const m = key ? d.months[key] : undefined
  if (m) m.rate = rate
  if (!m || (key && isOpenMonth(key))) d.rate = rate
}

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

/** Card bills you can link installments to */
export const cardRows = (s: TrackerState) => activeRows(s).filter((r) => r.mode === 'card')

/** Linked = its card bill is in that month */
const isLinked = (s: TrackerState, i: Installment, key: MonthKey) => {
  const r = s.rows.find((x) => x.id === i.cardRowId)
  return !!r && r.mode === 'card' && !!s.months[key]?.bills[r.id]
}

/** Installments charged this month on one card bill */
export function cardInstallments(s: TrackerState, key: MonthKey, rowId: string) {
  return s.installments.filter((i) => i.cardRowId === rowId && installmentPayment(i, key) !== null && i.monthly)
}

function unlinkedTotal(s: TrackerState, key: MonthKey, cur: Currency) {
  return s.installments
    .filter((i) => i.currency === cur && !isLinked(s, i, key) && installmentPayment(i, key) !== null)
    .reduce((sum, i) => sum + (i.monthly || 0), 0)
}

/** Closed or paid months whose bill an installment is charged into; removing or editing it changes them. */
export function installmentPaidMonths(s: TrackerState, inst: Installment): MonthKey[] {
  if (!inst.monthly) return []
  return Object.keys(s.months)
    .sort()
    .filter((key) => {
      if (installmentPayment(inst, key) === null) return false
      const rowId = isLinked(s, inst, key) ? inst.cardRowId : INSTALLMENT_ROW[inst.currency]
      return !isOpenMonth(key) || isPaid(s, key, rowId)
    })
}

/** What is left to pay after `key` across all installments, in SGD at that month's rate. */
export function installmentsOwed(s: TrackerState, key: MonthKey): number {
  const rate = monthRate(s, key)
  return s.installments.reduce((sum, i) => {
    const n = installmentPayment(i, key)
    const remaining = i.start > key ? i.months : n === null ? 0 : i.months - n
    return sum + toSgd(remaining * (i.monthly || 0), i.currency, rate)
  }, 0)
}

/** An installment nobody filled in: no name and no amount. */
export const isBlankInstallment = (i: Installment) => !i.item.trim() && !i.monthly

/** A bill's amount in a month, in its group's currency */
export function rowAmount(s: TrackerState, key: MonthKey, rowId: string): number {
  if (rowId === INSTALLMENT_ROW.SGD) return unlinkedTotal(s, key, 'SGD')
  if (rowId === INSTALLMENT_ROW.PHP) return unlinkedTotal(s, key, 'PHP')
  const row = s.rows.find((r) => r.id === rowId)
  const mb = s.months[key]?.bills[rowId]
  if (!row || !mb) return 0
  const cur = groupCurrency(s, row.groupId)
  const rate = monthRate(s, key)
  if (row.mode === 'card') {
    return cardInstallments(s, key, row.id).reduce((a, i) => a + convert(i.monthly, i.currency, cur, rate), 0)
  }
  return convert(mb.amount, mb.currency, cur, rate)
}

export function isPaid(s: TrackerState, key: MonthKey, rowId: string) {
  const m = s.months[key]
  if (!m) return false
  if (rowId === INSTALLMENT_ROW.SGD) return m.otherPaid.SGD
  if (rowId === INSTALLMENT_ROW.PHP) return m.otherPaid.PHP
  return !!m.bills[rowId]?.paid
}

export function setPaid(d: TrackerState, key: MonthKey, rowId: string, paid: boolean) {
  const m = d.months[key]
  if (!m) return
  if (rowId === INSTALLMENT_ROW.SGD) m.otherPaid.SGD = paid
  else if (rowId === INSTALLMENT_ROW.PHP) m.otherPaid.PHP = paid
  else if (m.bills[rowId]) m.bills[rowId].paid = paid
}

/** Set a bill's amount for one month, in its group's currency */
export function setAmount(d: TrackerState, key: MonthKey, rowId: string, amount: number) {
  const mb = d.months[key]?.bills[rowId]
  const row = d.rows.find((r) => r.id === rowId)
  if (!mb || !row) return
  mb.amount = amount
  mb.currency = groupCurrency(d, row.groupId)
}

/** Bill ids shown in a group for a month. Unlinked installments sit in the first group of their currency. */
export function groupRowIds(s: TrackerState, key: MonthKey, groupId: string): string[] {
  const m = s.months[key]
  if (!m) return []
  const g = groupOf(s, groupId)
  const ids = s.rows.filter((r) => r.groupId === groupId && m.bills[r.id]).map((r) => r.id)
  if (!g) return ids
  const firstOfCur = visibleGroups(s, key).find((x) => x.currency === g.currency)
  if (firstOfCur?.id === g.id && unlinkedTotal(s, key, g.currency)) ids.push(INSTALLMENT_ROW[g.currency])
  return ids
}

/** Groups to show for a month: those in use, plus removed ones this month still has bills in */
export function visibleGroups(s: TrackerState, key: MonthKey) {
  const m = s.months[key]
  return orderedGroups(s).filter((g) => !g.archived || s.rows.some((r) => r.groupId === g.id && m?.bills[r.id]))
}

export function visibleSections(s: TrackerState, key: MonthKey) {
  const groups = visibleGroups(s, key)
  return s.sections.filter((sec) => !sec.archived || groups.some((g) => g.sectionId === sec.id))
}

export function groupTotals(s: TrackerState, key: MonthKey, groupId: string) {
  const cur = groupCurrency(s, groupId)
  const rate = monthRate(s, key)
  const ids = groupRowIds(s, key, groupId)
  const native = ids.reduce((sum, id) => sum + rowAmount(s, key, id), 0)
  const paidNative = ids.filter((id) => isPaid(s, key, id)).reduce((sum, id) => sum + rowAmount(s, key, id), 0)
  return {
    native,
    sgd: toSgd(native, cur, rate),
    paidSgd: toSgd(paidNative, cur, rate),
    count: ids.filter((id) => rowAmount(s, key, id) !== 0).length,
    paidCount: ids.filter((id) => rowAmount(s, key, id) !== 0 && isPaid(s, key, id)).length,
  }
}

export const monthIncome = (s: TrackerState, key: MonthKey) => s.months[key]?.income ?? s.defaultIncome

export function monthSummary(s: TrackerState, key: MonthKey) {
  const groups = visibleGroups(s, key)
  const t = Object.fromEntries(groups.map((g) => [g.id, groupTotals(s, key, g.id)])) as Record<
    string,
    ReturnType<typeof groupTotals>
  >
  const income = monthIncome(s, key)
  const bills = groups.reduce((a, g) => a + t[g.id].sgd, 0)
  const expenses = bills + (s.months[key]?.adjustment || 0)
  const net = income - expenses
  const pct = income ? net / income : 0
  const paid = groups.reduce((a, g) => a + t[g.id].paidSgd, 0)
  const count = groups.reduce((a, g) => a + t[g.id].count, 0)
  const paidCount = groups.reduce((a, g) => a + t[g.id].paidCount, 0)
  return { t, bills, expenses, net, pct, income, paid, count, paidCount }
}

export { isVirtual }

/* ---------------- Settings: add, move, reorder ---------------- */

export function addSection(d: TrackerState): string {
  const id = uid('s')
  d.sections.push({ id, name: 'New section' })
  return id
}

export function addGroup(d: TrackerState, sectionId: string): string {
  const id = uid('g')
  d.groups.push({ id, name: 'New group', currency: 'PHP', sectionId })
  return id
}

export function addBill(d: TrackerState, groupId: string): string {
  const id = uid('r')
  d.rows.push({ id, label: 'New bill', groupId, mode: 'monthly', defaultAmount: 0 })
  return id
}

/** Move a bill to another group; it goes to the end of the list. */
export function moveBill(d: TrackerState, rowId: string, groupId: string) {
  const i = d.rows.findIndex((y) => y.id === rowId)
  if (i < 0) return
  const [x] = d.rows.splice(i, 1)
  x.groupId = groupId
  d.rows.push(x)
}

/** Move a group to another section; it goes to the end of that section. */
export function moveGroup(d: TrackerState, groupId: string, sectionId: string) {
  const i = d.groups.findIndex((g) => g.id === groupId)
  if (i < 0) return
  const [x] = d.groups.splice(i, 1)
  x.sectionId = sectionId
  d.groups.push(x)
}

/** Puts each item under the nearest heading above it, in the new order. */
function regroup(ids: string[], prefix: string): { id: string; parent: string }[] {
  const firstHeader = ids.find((x) => x.startsWith(prefix))
  let parent = firstHeader ? firstHeader.slice(prefix.length) : ''
  const out: { id: string; parent: string }[] = []
  for (const id of ids) {
    if (id.startsWith(prefix)) parent = id.slice(prefix.length)
    else out.push({ id, parent })
  }
  return out
}

/** Listed items first in the given order; items not listed (archived) keep their place after them. */
function reorder<T extends { id: string }>(items: T[], placed: { id: string; parent?: string }[], setParent?: (x: T, parent: string) => void) {
  const byId = new Map(items.map((x) => [x.id, x]))
  const moved = placed.flatMap(({ id, parent }) => {
    const x = byId.get(id)
    if (!x) return []
    if (setParent && parent !== undefined) setParent(x, parent)
    return [x]
  })
  return [...moved, ...items.filter((x) => !moved.includes(x))]
}

export function reorderSections(d: TrackerState, ids: string[]) {
  d.sections = reorder(d.sections, ids.map((id) => ({ id })))
}

/** `flatIds` is the drag list: group ids under `sec:<sectionId>` headings. */
export function reorderGroups(d: TrackerState, flatIds: string[]) {
  d.groups = reorder(d.groups, regroup(flatIds, 'sec:'), (g, p) => (g.sectionId = p))
}

/** `flatIds` is the drag list: bill ids under `grp:<groupId>` headings. */
export function reorderBills(d: TrackerState, flatIds: string[]) {
  d.rows = reorder(d.rows, regroup(flatIds, 'grp:'), (r, p) => (r.groupId = p))
}
