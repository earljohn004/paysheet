import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  addBill, addGroup, addMonths, addSection, createMonth, currentKey, dueLabel, groupRowIds, initialState, installmentPaidMonths, installmentsOwed, isBlankInstallment, monthSummary,
  moveBill, moveGroup, orderedGroups, removeBill, removeGroup, removeSection, reorderBills, reorderGroups, reorderSections,
  rowAmount, setAmount, setPaid, setRate, syncOpenMonths,
} from '@/lib/state'
import { INSTALLMENT_ROW, type Installment, type TrackerState } from '@/types/tracker'

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-15T10:00:00+08:00'))
})
afterEach(() => vi.useRealTimers())

/** Clone, mutate, then sync open months, like useTracker's update(). */
const change = (d: TrackerState, fn: (x: TrackerState) => void) => {
  const next = structuredClone(d)
  fn(next)
  syncOpenMonths(d, next)
  return next
}

const row = (d: TrackerState, label: string) => d.rows.find((r) => r.label === label)!
// Seed groups in order: [Fixed SGD, Fixed PHP, Other SGD, Other PHP]
const sgdGroup = (d: TrackerState) => d.groups[0]
const phpGroup = (d: TrackerState) => d.groups[1]

describe('setRate', () => {
  const build = () => {
    const d = initialState()
    const open = currentKey()
    const past = addMonths(open, -12)
    createMonth(d, open)
    createMonth(d, past)
    d.rate = 40
    d.months[open].rate = 40
    d.months[past].rate = 40
    return { d, open, past }
  }

  it('sets only the Settings rate without a month', () => {
    const { d, open } = build()
    setRate(d, undefined, 50)
    expect(d.rate).toBe(50)
    expect(d.months[open].rate).toBe(40)
  })

  it('sets the month and Settings rate for an open month', () => {
    const { d, open } = build()
    setRate(d, open, 50)
    expect([d.rate, d.months[open].rate]).toEqual([50, 50])
  })

  it('sets only the month rate for a past month', () => {
    const { d, past } = build()
    setRate(d, past, 50)
    expect(d.months[past].rate).toBe(50)
    expect(d.rate).toBe(40)
  })

  it('sets the Settings rate for a month with no entry', () => {
    const { d } = build()
    setRate(d, addMonths(currentKey(), 24), 50)
    expect(d.rate).toBe(50)
  })
})

describe('createMonth', () => {
  const build = () => {
    const d = initialState()
    d.rate = 40
    d.defaultIncome = 1000
    row(d, 'Singapore Rental').defaultAmount = 500
    row(d, 'CC: CITI').defaultAmount = 70
    row(d, 'Recurring: Box Hill').defaultAmount = 9000
    row(d, 'GIRO: Tax').archived = true
    createMonth(d, '2026-12')
    return d
  }

  it('copies active rows only', () => {
    const d = build()
    expect(d.months['2026-12'].bills[row(d, 'GIRO: Tax').id]).toBeUndefined()
    expect(Object.keys(d.months['2026-12'].bills)).toHaveLength(d.rows.length - 1)
  })

  it('starts fixed bills at the default and monthly/card at 0', () => {
    const d = build()
    const b = d.months['2026-12'].bills
    expect(b[row(d, 'Singapore Rental').id].amount).toBe(500)
    expect(b[row(d, 'CC: CITI').id].amount).toBe(0)
    expect(b[row(d, 'Bills: Helper').id].amount).toBe(0)
  })

  it('copies income and rate, and uses the group currency', () => {
    const d = build()
    const m = d.months['2026-12']
    expect([m.income, m.rate]).toEqual([1000, 40])
    expect(m.bills[row(d, 'Singapore Rental').id].currency).toBe('SGD')
    expect(m.bills[row(d, 'Recurring: Box Hill').id].currency).toBe('PHP')
  })

  it('does not overwrite an existing month', () => {
    const d = build()
    d.months['2026-12'].income = 1
    createMonth(d, '2026-12')
    expect(d.months['2026-12'].income).toBe(1)
  })
})

describe('syncOpenMonths', () => {
  const build = () => {
    const d = initialState()
    d.rate = 40
    row(d, 'Singapore Rental').defaultAmount = 100
    createMonth(d, '2026-12')
    createMonth(d, '2026-06')
    return d
  }

  it('adds a new bill to open months only', () => {
    const d = build()
    let id = ''
    const next = change(d, (x) => { id = addBill(x, phpGroup(x).id) })
    expect(next.months['2026-12'].bills[id]).toBeDefined()
    expect(next.months['2026-06'].bills[id]).toBeUndefined()
  })

  it('drops an archived unpaid bill from an open month', () => {
    const d = build()
    const id = row(d, 'GIRO: Tax').id
    const next = change(d, (x) => { x.rows.find((r) => r.id === id)!.archived = true })
    expect(next.months['2026-12'].bills[id]).toBeUndefined()
  })

  it('keeps an archived paid bill in an open month', () => {
    const d = build()
    const id = row(d, 'GIRO: Tax').id
    setPaid(d, '2026-12', id, true)
    const next = change(d, (x) => { x.rows.find((r) => r.id === id)!.archived = true })
    expect(next.months['2026-12'].bills[id]).toBeDefined()
  })

  it('converts the amount when a bill moves to a group of the other currency', () => {
    const d = build()
    const id = row(d, 'Singapore Rental').id
    const next = change(d, (x) => moveBill(x, id, phpGroup(x).id))
    expect(next.months['2026-12'].bills[id]).toMatchObject({ amount: 4000, currency: 'PHP' })
    expect(next.months['2026-06'].bills[id]).toMatchObject({ amount: 100, currency: 'SGD' })
  })

  it('updates open months still at the old fixed default', () => {
    const d = build()
    const id = row(d, 'Singapore Rental').id
    const next = change(d, (x) => { x.rows.find((r) => r.id === id)!.defaultAmount = 150 })
    expect(next.months['2026-12'].bills[id].amount).toBe(150)
    expect(next.months['2026-06'].bills[id].amount).toBe(100)
  })

  it('keeps a hand-edited amount when the fixed default changes', () => {
    const d = build()
    const id = row(d, 'Singapore Rental').id
    setAmount(d, '2026-12', id, 120)
    const next = change(d, (x) => { x.rows.find((r) => r.id === id)!.defaultAmount = 150 })
    expect(next.months['2026-12'].bills[id].amount).toBe(120)
  })
})

describe('removeBill / removeGroup / removeSection', () => {
  const build = () => {
    const d = initialState()
    createMonth(d, '2026-12')
    createMonth(d, '2026-06')
    return d
  }

  it('deletes an unused bill and clears linked installments', () => {
    const d = initialState()
    createMonth(d, '2026-12')
    const card = row(d, 'CC: CITI')
    d.installments.push({ id: 'i1', item: 'x', cardRowId: card.id, currency: 'SGD', monthly: 10, start: '2026-12', months: 3 })
    removeBill(d, card.id)
    expect(d.rows.some((r) => r.id === card.id)).toBe(false)
    expect(d.months['2026-12'].bills[card.id]).toBeUndefined()
    expect(d.installments[0].cardRowId).toBe('')
  })

  it('archives a bill used by a past month', () => {
    const d = build()
    const r = row(d, 'GIRO: Tax')
    removeBill(d, r.id)
    expect(r.archived).toBe(true)
    expect(d.rows).toContain(r)
  })

  it('archives a bill paid in an open month', () => {
    const d = initialState()
    createMonth(d, '2026-12')
    const r = row(d, 'GIRO: Tax')
    setPaid(d, '2026-12', r.id, true)
    removeBill(d, r.id)
    expect(r.archived).toBe(true)
  })

  it('ignores an unknown bill', () => {
    const d = build()
    removeBill(d, 'nope')
    expect(d.rows).toHaveLength(initialState().rows.length)
  })

  it('deletes an empty group and archives one with rows', () => {
    const d = build()
    const empty = addGroup(d, d.sections[0].id)
    removeGroup(d, empty)
    removeGroup(d, sgdGroup(d).id)
    expect(d.groups.some((g) => g.id === empty)).toBe(false)
    expect(sgdGroup(d).archived).toBe(true)
  })

  it('deletes an empty section and archives one with groups', () => {
    const d = build()
    const empty = addSection(d)
    removeSection(d, empty)
    removeSection(d, d.sections[0].id)
    expect(d.sections.some((s) => s.id === empty)).toBe(false)
    expect(d.sections[0].archived).toBe(true)
  })
})

describe('addSection / addGroup / addBill', () => {
  it('appends a section with defaults and returns its id', () => {
    const d = initialState()
    const id = addSection(d)
    expect(d.sections.at(-1)).toEqual({ id, name: 'New section' })
  })

  it('appends a group under the given section', () => {
    const d = initialState()
    const id = addGroup(d, d.sections[1].id)
    expect(d.groups.at(-1)).toEqual({ id, name: 'New group', currency: 'PHP', sectionId: d.sections[1].id })
  })

  it('appends a monthly bill under the given group', () => {
    const d = initialState()
    const id = addBill(d, phpGroup(d).id)
    expect(d.rows.at(-1)).toEqual({ id, label: 'New bill', groupId: phpGroup(d).id, mode: 'monthly', defaultAmount: 0 })
  })

  it('returns unique ids', () => {
    const d = initialState()
    const ids = [addSection(d), addSection(d), addGroup(d, 's'), addGroup(d, 's'), addBill(d, 'g'), addBill(d, 'g')]
    expect(new Set(ids).size).toBe(ids.length)
  })
})

describe('moveBill', () => {
  it('changes the group and moves the bill to the end', () => {
    const d = initialState()
    const r = d.rows[0]
    moveBill(d, r.id, phpGroup(d).id)
    expect(d.rows.at(-1)).toBe(r)
    expect(r.groupId).toBe(phpGroup(d).id)
  })

  it('ignores an unknown bill', () => {
    const d = initialState()
    const before = structuredClone(d)
    moveBill(d, 'nope', phpGroup(d).id)
    expect(d).toEqual(before)
  })

  it('gives an open month bill the new group currency', () => {
    const d = initialState()
    createMonth(d, '2026-12')
    const id = d.rows[0].id
    const next = change(d, (x) => moveBill(x, id, phpGroup(x).id))
    expect(next.months['2026-12'].bills[id].currency).toBe('PHP')
  })
})

describe('reorderSections', () => {
  it('follows the given ids and ignores unknown ones', () => {
    const d = initialState()
    const [a, b] = d.sections.map((s) => s.id)
    reorderSections(d, [b, 'nope', a])
    expect(d.sections.map((s) => s.id)).toEqual([b, a])
  })

  it('keeps unlisted sections after the listed ones', () => {
    const d = initialState()
    const [a, b] = d.sections.map((s) => s.id)
    d.sections[0].archived = true
    reorderSections(d, [b])
    expect(d.sections.map((s) => s.id)).toEqual([b, a])
  })
})

describe('reorderGroups', () => {
  const ids = (d: TrackerState) => d.groups.map((g) => g.id)

  it('follows the list and reassigns the section from the header', () => {
    const d = initialState()
    const [g1, g2, g3, g4] = ids(d)
    const [s1, s2] = d.sections.map((s) => s.id)
    reorderGroups(d, [`sec:${s1}`, g3, g1, `sec:${s2}`, g2, g4])
    expect(ids(d)).toEqual([g3, g1, g2, g4])
    expect(d.groups.map((g) => g.sectionId)).toEqual([s1, s1, s2, s2])
  })

  it('keeps unlisted (archived) groups after the listed ones', () => {
    const d = initialState()
    const [g1, g2, g3, g4] = ids(d)
    d.groups[0].archived = true
    reorderGroups(d, [`sec:${d.sections[0].id}`, g2, g3, g4])
    expect(ids(d)).toEqual([g2, g3, g4, g1])
  })

  it('is reflected by orderedGroups', () => {
    const d = initialState()
    const [g1, g2, g3, g4] = ids(d)
    const [s1, s2] = d.sections.map((s) => s.id)
    reorderGroups(d, [`sec:${s1}`, g2, g1, `sec:${s2}`, g4, g3])
    expect(orderedGroups(d).map((g) => g.id)).toEqual([g2, g1, g4, g3])
  })
})

describe('reorderBills', () => {
  it('follows the list and reassigns the group from the header', () => {
    const d = initialState()
    const [r1, r2, r3] = d.rows.map((r) => r.id)
    const [g1, g2] = d.groups.map((g) => g.id)
    reorderBills(d, [`grp:${g1}`, r3, r1, `grp:${g2}`, r2])
    expect(d.rows.slice(0, 3).map((r) => r.id)).toEqual([r3, r1, r2])
    expect(d.rows.slice(0, 3).map((r) => r.groupId)).toEqual([g1, g1, g2])
  })

  it('keeps unlisted (archived) bills after the listed ones', () => {
    const d = initialState()
    const [r1, r2, r3] = d.rows.map((r) => r.id)
    d.rows[0].archived = true
    reorderBills(d, [`grp:${d.groups[0].id}`, r3, r2])
    expect(d.rows.slice(0, 3).map((r) => r.id)).toEqual([r3, r2, r1])
  })
})

describe('money', () => {
  const build = () => {
    const d = initialState()
    d.rate = 40
    createMonth(d, '2026-12')
    return d
  }

  it('sums linked installments on a card row in the group currency', () => {
    const d = build()
    const card = row(d, 'CC: CITI')
    d.installments.push(
      { id: 'a', item: 'a', cardRowId: card.id, currency: 'PHP', monthly: 4000, start: '2026-12', months: 3 },
      { id: 'b', item: 'b', cardRowId: card.id, currency: 'SGD', monthly: 20, start: '2026-12', months: 3 },
      { id: 'c', item: 'c', cardRowId: card.id, currency: 'SGD', monthly: 99, start: '2026-01', months: 3 },
    )
    expect(rowAmount(d, '2026-12', card.id)).toBe(120)
  })

  it('shows unlinked installments only in the first visible group of that currency', () => {
    const d = build()
    d.installments.push({ id: 'a', item: 'a', cardRowId: '', currency: 'SGD', monthly: 10, start: '2026-12', months: 3 })
    expect(groupRowIds(d, '2026-12', d.groups[0].id)).toContain(INSTALLMENT_ROW.SGD)
    expect(groupRowIds(d, '2026-12', d.groups[2].id)).not.toContain(INSTALLMENT_ROW.SGD)
    expect(groupRowIds(d, '2026-12', d.groups[1].id)).not.toContain(INSTALLMENT_ROW.SGD)
  })

  it('computes net as income minus group SGD totals and adjustment', () => {
    const d = build()
    d.months['2026-12'].income = 1000
    d.months['2026-12'].adjustment = 5
    setAmount(d, '2026-12', row(d, 'Singapore Rental').id, 100)
    setAmount(d, '2026-12', row(d, 'Bills: Helper').id, 800)
    expect(monthSummary(d, '2026-12').net).toBe(1000 - (100 + 20 + 5))
  })
})

describe('moveGroup', () => {
  it('moves the group to the end of the other section', () => {
    const d = initialState()
    const [s1, s2] = d.sections.map((s) => s.id)
    const g = d.groups.find((x) => x.sectionId === s1)!
    moveGroup(d, g.id, s2)
    expect(g.sectionId).toBe(s2)
    expect(orderedGroups(d).filter((x) => x.sectionId === s2).at(-1)!.id).toBe(g.id)
  })

  it('ignores an unknown group', () => {
    const d = initialState()
    const before = structuredClone(d.groups)
    moveGroup(d, 'nope', d.sections[1].id)
    expect(d.groups).toEqual(before)
  })
})

describe('single-parent reorders', () => {
  it('reorderGroups with one section leaves the other sections alone', () => {
    const d = initialState()
    const [s1, s2] = d.sections.map((s) => s.id)
    const inS1 = d.groups.filter((g) => g.sectionId === s1).map((g) => g.id)
    const inS2 = d.groups.filter((g) => g.sectionId === s2).map((g) => g.id)
    reorderGroups(d, [`sec:${s1}`, ...[...inS1].reverse()])
    expect(orderedGroups(d).map((g) => g.id)).toEqual([...inS1].reverse().concat(inS2))
    expect(d.groups.filter((g) => g.sectionId === s2).map((g) => g.id)).toEqual(inS2)
  })

  it('reorderBills with one group leaves the other groups alone', () => {
    const d = initialState()
    const g = d.groups.find((x) => d.rows.filter((r) => r.groupId === x.id).length > 1)!
    const mine = d.rows.filter((r) => r.groupId === g.id).map((r) => r.id)
    const others = d.rows.filter((r) => r.groupId !== g.id).map((r) => [r.id, r.groupId])
    reorderBills(d, [`grp:${g.id}`, ...[...mine].reverse()])
    expect(d.rows.filter((r) => r.groupId === g.id).map((r) => r.id)).toEqual([...mine].reverse())
    expect(d.rows.filter((r) => r.groupId !== g.id).map((r) => [r.id, r.groupId])).toEqual(others)
  })
})

describe('installment helpers', () => {
  const inst = (o: Partial<Installment> = {}): Installment => ({
    id: 'a', item: 'a', cardRowId: '', currency: 'SGD', monthly: 10, start: '2026-10', months: 4, ...o,
  })
  const build = () => {
    const d = initialState()
    d.rate = 40
    for (const k of ['2026-10', '2026-11', '2026-12', '2027-01']) createMonth(d, k)
    return d
  }

  it('installmentPaidMonths counts closed months and paid open months, not unpaid open ones', () => {
    const d = build()
    const i = inst()
    d.installments.push(i)
    expect(installmentPaidMonths(d, i)).toEqual(['2026-10', '2026-11'])
    d.months['2026-12'].otherPaid.SGD = true
    expect(installmentPaidMonths(d, i)).toEqual(['2026-10', '2026-11', '2026-12'])
  })

  it('installmentPaidMonths uses the card bill paid flag when linked', () => {
    const d = build()
    const card = row(d, 'CC: CITI')
    const i = inst({ cardRowId: card.id, start: '2026-12' })
    d.installments.push(i)
    expect(installmentPaidMonths(d, i)).toEqual([])
    setPaid(d, '2026-12', card.id, true)
    expect(installmentPaidMonths(d, i)).toEqual(['2026-12'])
  })

  it('installmentPaidMonths is empty for a zero monthly', () => {
    const d = build()
    expect(installmentPaidMonths(d, inst({ monthly: 0 }))).toEqual([])
  })

  it('installmentsOwed counts remaining payments after the month', () => {
    const d = build()
    d.installments.push(inst())
    expect(installmentsOwed(d, '2026-11')).toBe(20)
    expect(installmentsOwed(d, '2026-10')).toBe(30)
    expect(installmentsOwed(d, '2027-01')).toBe(0)
    expect(installmentsOwed(d, '2027-02')).toBe(0)
  })

  it('installmentsOwed counts a not-yet-started installment in full', () => {
    const d = build()
    d.installments.push(inst({ start: '2027-01' }))
    expect(installmentsOwed(d, '2026-11')).toBe(40)
  })

  it('installmentsOwed converts PHP at the month rate', () => {
    const d = build()
    d.months['2026-11'].rate = 50
    d.installments.push(inst({ currency: 'PHP', monthly: 100 }))
    expect(installmentsOwed(d, '2026-11')).toBe(4)
  })

  it('isBlankInstallment needs no name and no amount', () => {
    expect(isBlankInstallment(inst({ item: '  ', monthly: 0 }))).toBe(true)
    expect(isBlankInstallment(inst({ item: 'x', monthly: 0 }))).toBe(false)
    expect(isBlankInstallment(inst({ item: '', monthly: 5 }))).toBe(false)
  })
})

describe('dueLabel', () => {
  const today = new Date(2026, 11, 15, 23, 59)
  it('is empty without a due day', () => {
    expect(dueLabel(undefined, '2026-12', today, false)).toEqual({ text: '', tone: '' })
    expect(dueLabel(0, '2026-12', today, false)).toEqual({ text: '', tone: '' })
  })
  it('counts days ahead, ignoring time of day', () => {
    expect(dueLabel(20, '2026-12', today, false)).toEqual({ text: 'Due 20th · in 5 days', tone: '' })
    expect(dueLabel(18, '2026-12', new Date(2026, 11, 15, 0, 0), false)).toEqual({ text: 'Due 18th · in 3 days', tone: 'soon' })
    expect(dueLabel(18, '2026-12', today, false).text).toBe('Due 18th · in 3 days')
  })
  it('handles tomorrow, today and overdue', () => {
    expect(dueLabel(16, '2026-12', today, false)).toEqual({ text: 'Due 16th · tomorrow', tone: 'soon' })
    expect(dueLabel(15, '2026-12', today, false)).toEqual({ text: 'Due 15th · today', tone: 'soon' })
    expect(dueLabel(14, '2026-12', today, false)).toEqual({ text: 'Due 14th · overdue 1 day', tone: 'late' })
    expect(dueLabel(6, '2026-12', today, false)).toEqual({ text: 'Due 6th · overdue 9 days', tone: 'late' })
  })
  it('shows the date only when paid or in another month', () => {
    expect(dueLabel(6, '2026-12', today, true)).toEqual({ text: 'Due 6th', tone: '' })
    expect(dueLabel(6, '2027-01', today, false)).toEqual({ text: 'Due 6th', tone: '' })
    expect(dueLabel(6, '2026-11', today, false)).toEqual({ text: 'Due 6th', tone: '' })
  })
  it('uses the right ordinal suffix', () => {
    const o = (d: number) => dueLabel(d, '2027-01', today, false).text.replace('Due ', '')
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 23, 31].map(o)).toEqual(['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd', '23rd', '31st'])
  })
  it('clamps to the month length', () => {
    expect(dueLabel(31, '2027-02', today, false).text).toBe('Due 28th')
    expect(dueLabel(31, '2028-02', today, false).text).toBe('Due 29th')
    expect(dueLabel(31, '2027-04', today, false).text).toBe('Due 30th')
  })
})
