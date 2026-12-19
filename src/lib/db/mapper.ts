/** Turns the app's state into database rows and back. */
import type { Currency, Installment, MonthData, Row, TrackerState } from '@/types/tracker'
import type { Snapshot } from './schema'

const num = (id: string) => Number(id)
const str = (id: number | null) => (id === null ? '' : String(id))
/** Money is stored as integer cents; the app works in major units. */
const toCents = (n: number) => Math.round(n * 100)
const fromCents = (c: number) => c / 100

export const emptySnapshot = (): Snapshot => ({
  settings: [],
  sections: [],
  billGroups: [],
  bills: [],
  installments: [],
  months: [],
  monthBills: [],
})

export function toSnapshot(s: TrackerState): Snapshot {
  const snap = emptySnapshot()
  snap.settings.push({
    id: num(s.settingsId),
    rate: s.rate,
    defaultIncome: toCents(s.defaultIncome),
    hideTotals: s.hideTotals,
  })
  s.sections.forEach((x, position) =>
    snap.sections.push({ id: num(x.id), name: x.name, position, archived: !!x.archived }),
  )
  s.groups.forEach((g, position) =>
    snap.billGroups.push({
      id: num(g.id),
      sectionId: num(g.sectionId),
      name: g.name,
      currency: g.currency,
      position,
      archived: !!g.archived,
    }),
  )
  s.rows.forEach((r, position) =>
    snap.bills.push({
      id: num(r.id),
      groupId: num(r.groupId),
      label: r.label,
      mode: r.mode,
      defaultAmount: toCents(r.defaultAmount),
      dueDay: r.dueDay ?? 0,
      position,
      archived: !!r.archived,
    }),
  )
  s.installments.forEach((i, position) =>
    snap.installments.push({
      id: num(i.id),
      item: i.item,
      cardBillId: i.cardRowId && s.rows.some((r) => r.id === i.cardRowId) ? num(i.cardRowId) : null,
      currency: i.currency,
      monthlyAmount: toCents(i.monthly),
      startMonth: i.start,
      months: i.months,
      position,
    }),
  )
  for (const [month, m] of Object.entries(s.months)) {
    snap.months.push({
      id: num(m.id),
      month,
      income: toCents(m.income),
      adjustment: toCents(m.adjustment),
      rate: m.rate,
      otherSgdPaid: m.otherPaid.SGD,
      otherPhpPaid: m.otherPaid.PHP,
      createdAt: m.createdAt,
    })
    for (const [billId, mb] of Object.entries(m.bills)) {
      snap.monthBills.push({
        id: num(mb.id),
        monthId: num(m.id),
        billId: num(billId),
        amount: toCents(mb.amount),
        currency: mb.currency,
        paid: mb.paid,
      })
    }
  }
  return snap
}

const byPosition = <T extends { position: number; id: number }>(rows: T[]) =>
  [...rows].sort((a, b) => a.position - b.position || a.id - b.id)

/** Returns null when the database is empty (first run). */
export function fromSnapshot(snap: Snapshot): TrackerState | null {
  const settings = snap.settings[0]
  if (!settings) return null
  const months: Record<string, MonthData> = {}
  const monthKeyById = new Map<number, string>()
  for (const m of snap.months) {
    monthKeyById.set(m.id, m.month)
    months[m.month] = {
      id: str(m.id),
      bills: {},
      income: fromCents(m.income),
      adjustment: fromCents(m.adjustment),
      rate: m.rate,
      otherPaid: { SGD: m.otherSgdPaid, PHP: m.otherPhpPaid },
      createdAt: m.createdAt,
    }
  }
  for (const mb of snap.monthBills) {
    const key = monthKeyById.get(mb.monthId)
    if (!key) continue
    months[key].bills[str(mb.billId)] = {
      id: str(mb.id),
      amount: fromCents(mb.amount),
      currency: mb.currency as Currency,
      paid: mb.paid,
    }
  }
  return {
    settingsId: str(settings.id),
    rate: settings.rate,
    defaultIncome: fromCents(settings.defaultIncome),
    hideTotals: !!settings.hideTotals,
    sections: byPosition(snap.sections).map((x) => ({
      id: str(x.id),
      name: x.name,
      ...(x.archived ? { archived: true } : {}),
    })),
    groups: byPosition(snap.billGroups).map((g) => ({
      id: str(g.id),
      name: g.name,
      currency: g.currency as Currency,
      sectionId: str(g.sectionId),
      ...(g.archived ? { archived: true } : {}),
    })),
    rows: byPosition(snap.bills).map<Row>((r) => ({
      id: str(r.id),
      label: r.label,
      groupId: str(r.groupId),
      mode: r.mode,
      defaultAmount: fromCents(r.defaultAmount),
      ...(r.archived ? { archived: true } : {}),
      ...(r.dueDay ? { dueDay: r.dueDay } : {}),
    })),
    installments: byPosition(snap.installments).map<Installment>((i) => ({
      id: str(i.id),
      item: i.item,
      cardRowId: str(i.cardBillId),
      currency: i.currency as Currency,
      monthly: fromCents(i.monthlyAmount),
      start: i.startMonth,
      months: i.months,
    })),
    months,
  }
}
