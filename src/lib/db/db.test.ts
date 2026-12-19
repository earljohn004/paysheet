import { afterEach, describe, expect, it, vi } from 'vitest'
import { createMonth, initialState, removeBill, rowAmount, syncOpenMonths } from '@/lib/state'
import type { TrackerState } from '@/types/tracker'
import { diff, isEmpty, TABLE_ORDER, type ChangeSet } from './diff'
import { emptySnapshot, fromSnapshot, toSnapshot } from './mapper'
import { fromRecord, PocketBaseRepository, toRecord } from './pocketbase'
import type { Snapshot, TableName } from './schema'

/** Same as the app's update(): change a copy, then let open months follow Settings */
function change(s: TrackerState, fn: (d: TrackerState) => void) {
  const d = structuredClone(s)
  fn(d)
  syncOpenMonths(s, d)
  return d
}

/** What the server hands back: every row through its record body and back. */
function roundTrip(snap: Snapshot): Snapshot {
  const out = {} as Record<TableName, unknown[]>
  for (const t of TABLE_ORDER) out[t] = snap[t].map((r) => fromRecord(t, toRecord(t, r)))
  return out as unknown as Snapshot
}

afterEach(() => vi.useRealTimers())

describe('month entries', () => {
  it('keep their own amounts when Settings change later', () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-15T10:00:00+08:00'))
    let s = initialState()
    const rent = s.rows.find((r) => r.label === 'Singapore Rental')!
    s = change(s, (d) => {
      d.rows.find((r) => r.id === rent.id)!.defaultAmount = 2500
      createMonth(d, '2026-12')
    })
    expect(rowAmount(s, '2026-12', rent.id)).toBe(2500)

    // February 2027: rent goes up
    vi.setSystemTime(new Date('2027-02-03T10:00:00+08:00'))
    s = change(s, (d) => {
      d.rows.find((r) => r.id === rent.id)!.defaultAmount = 2800
      createMonth(d, '2027-02')
    })
    expect(rowAmount(s, '2027-02', rent.id)).toBe(2800)
    expect(rowAmount(s, '2026-12', rent.id)).toBe(2500)

    // Removing the bill keeps December's history, archives the bill
    s = change(s, (d) => removeBill(d, rent.id))
    expect(s.rows.find((r) => r.id === rent.id)?.archived).toBe(true)
    expect(s.months['2026-12'].bills[rent.id]).toBeDefined()
    expect(s.months['2027-02'].bills[rent.id]).toBeUndefined()
  })

  it('this month follows a Settings change it has not overridden', () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-15T10:00:00+08:00'))
    let s = initialState()
    const rent = s.rows.find((r) => r.label === 'Singapore Rental')!
    s = change(s, (d) => createMonth(d, '2026-12'))
    s = change(s, (d) => void (d.rows.find((r) => r.id === rent.id)!.defaultAmount = 2500))
    expect(rowAmount(s, '2026-12', rent.id)).toBe(2500)
    s = change(s, (d) => void (d.months['2026-12'].bills[rent.id].amount = 2600))
    s = change(s, (d) => void (d.rows.find((r) => r.id === rent.id)!.defaultAmount = 2700))
    expect(rowAmount(s, '2026-12', rent.id)).toBe(2600)
  })
})

describe('records', () => {
  it('save and load the same state', () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-15T10:00:00+08:00'))
    let s = initialState()
    s = change(s, (d) => {
      createMonth(d, '2026-12')
      d.installments.push({
        id: '1',
        item: 'Phone',
        cardRowId: d.rows.find((r) => r.mode === 'card')!.id,
        currency: 'SGD',
        monthly: 10,
        start: '2026-11',
        months: 6,
      })
    })
    let saved = emptySnapshot()
    expect(fromSnapshot(roundTrip(toSnapshot(s)))).toEqual(s)

    // Edits, removals and a new month go through as small changes
    vi.setSystemTime(new Date('2027-01-05T10:00:00+08:00'))
    saved = toSnapshot(s)
    const firstBill = s.rows[0].id
    s = change(s, (d) => {
      d.months['2026-12'].bills[firstBill].paid = true
      createMonth(d, '2027-01')
      removeBill(d, d.rows[3].id)
    })
    expect(isEmpty(diff(saved, toSnapshot(s)))).toBe(false)
    expect(fromSnapshot(roundTrip(toSnapshot(s)))).toEqual(s)
    expect(isEmpty(diff(roundTrip(toSnapshot(s)), toSnapshot(s)))).toBe(true)
  })

  it('round-trips the hide-totals flag through the settings row', () => {
    const s = change(initialState(), (d) => {
      d.hideTotals = true
    })
    expect(toSnapshot(s).settings[0].hideTotals).toBe(true)
    expect(fromSnapshot(roundTrip(toSnapshot(s)))!.hideTotals).toBe(true)
  })

  it('round-trips a bill due day, and omits it when none', () => {
    const s = change(initialState(), (d) => {
      d.rows[0].dueDay = 6
    })
    const snap = toSnapshot(s)
    expect(snap.bills[0].dueDay).toBe(6)
    expect(snap.bills[1].dueDay).toBe(0)
    const back = fromSnapshot(roundTrip(snap))!
    expect(back.rows[0].dueDay).toBe(6)
    expect('dueDay' in back.rows[1]).toBe(false)
  })

  it('stores money as integer cents', () => {
    let s = initialState()
    s = change(s, (d) => {
      d.defaultIncome = 10.24
      createMonth(d, '2026-12')
      d.months['2026-12'].bills[d.rows[0].id].amount = 1500.5
      d.months['2026-12'].adjustment = -0.07
    })
    const snap = toSnapshot(s)
    expect(snap.settings[0].defaultIncome).toBe(1024)
    expect(snap.monthBills.find((b) => b.billId === Number(s.rows[0].id))!.amount).toBe(150050)
    expect(snap.months[0].adjustment).toBe(-7)
    expect(fromSnapshot(roundTrip(snap))).toEqual(s)
  })

  it('keeps a settings id other than 1', () => {
    const s = { ...initialState(), settingsId: '9000000000000001' }
    expect(fromSnapshot(roundTrip(toSnapshot(s)))!.settingsId).toBe('9000000000000001')
  })

  it('maps an empty relation to null and back', () => {
    const row = { id: 5, item: 'x', cardBillId: null, currency: 'SGD', monthlyAmount: 1, startMonth: '2026-01', months: 2, position: 0 }
    const rec = toRecord('installments', row)
    expect(rec.card_bill_id).toBe('')
    expect(rec.id).toBe('5')
    expect(fromRecord('installments', { ...rec, collectionId: 'c', created: 'now' })).toEqual(row)
  })
})

describe('PocketBaseRepository.apply', () => {
  function stub() {
    const calls: string[] = []
    const send = vi.fn(async () => [])
    const client = {
      authStore: { record: { id: 'user1' } },
      createBatch: () => ({
        collection: (name: string) => ({
          create: (body: Record<string, unknown>) => calls.push(`create ${name} ${JSON.stringify(body)}`),
          update: (id: string, body: Record<string, unknown>) => calls.push(`update ${name} ${id} ${JSON.stringify(body)}`),
          delete: (id: string) => calls.push(`delete ${name} ${id}`),
        }),
        send,
      }),
    }
    return { calls, send, repo: new PocketBaseRepository(client as never) }
  }
  const none = (): ChangeSet => {
    const c = {} as Record<TableName, { insert: unknown[]; update: unknown[]; remove: number[] }>
    for (const t of TABLE_ORDER) c[t] = { insert: [], update: [], remove: [] }
    return c as unknown as ChangeSet
  }

  it('queues removes children-first, then writes parents-first, and sends once', async () => {
    const { calls, send, repo } = stub()
    const c = none()
    c.settings.remove = [1]
    c.bills.remove = [2, 3]
    c.installments.insert = [
      { id: 7, item: 'Phone', cardBillId: null, currency: 'SGD', monthlyAmount: 1000, startMonth: '2026-11', months: 6, position: 0 },
    ]
    c.sections.update = [{ id: 4, name: 'Home', position: 1, archived: false }]
    await repo.apply(c)
    expect(calls).toEqual([
      'delete bills 2',
      'delete bills 3',
      'delete settings 1',
      'update sections 4 {"name":"Home","position":1,"archived":false}',
      'create installments {"id":"7","item":"Phone","card_bill_id":"","currency":"SGD","monthly_amount":1000,"start_month":"2026-11","months":6,"position":0,"owner":"user1"}',
    ])
    expect(send).toHaveBeenCalledTimes(1)
  })

  it('puts owner on creates and not on updates', async () => {
    const { calls, repo } = stub()
    const c = none()
    c.sections.insert = [{ id: 4, name: 'Home', position: 1, archived: false }]
    c.sections.update = [{ id: 5, name: 'Car', position: 2, archived: false }]
    await repo.apply(c)
    expect(calls[0]).toContain('"owner":"user1"')
    expect(calls[1]).not.toContain('owner')
  })

  it('does not call send for an empty change set', async () => {
    const { send, repo } = stub()
    await repo.apply(none())
    expect(send).not.toHaveBeenCalled()
  })
})
