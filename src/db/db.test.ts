import { getTableColumns } from 'drizzle-orm'
import { drizzle } from 'drizzle-orm/sql-js'
import initSqlJs from 'sql.js'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createMonth, initialState, removeBill, rowAmount, syncOpenMonths } from '../state'
import type { TrackerState } from '../types'
import { diff, isEmpty } from './diff'
import { emptySnapshot, fromSnapshot, toSnapshot } from './mapper'
import { MIGRATIONS } from './migrations'
import { SQL_NAMES, TABLES, type TableName } from './schema'
import { applyChanges, loadAll, migrate } from './sqlite'

async function freshDb() {
  const SQL = await initSqlJs()
  const sqlite = new SQL.Database()
  sqlite.run('PRAGMA foreign_keys = ON')
  migrate(sqlite, MIGRATIONS)
  return { sqlite, db: drizzle(sqlite) }
}

/** Same as the app's update(): change a copy, then let open months follow Settings */
function change(s: TrackerState, fn: (d: TrackerState) => void) {
  const d = structuredClone(s)
  fn(d)
  syncOpenMonths(s, d)
  return d
}

const SQL_TYPE: Record<string, string> = {
  SQLiteInteger: 'INTEGER',
  SQLiteBoolean: 'INTEGER',
  SQLiteReal: 'REAL',
  SQLiteText: 'TEXT',
}

afterEach(() => vi.useRealTimers())

describe('schema', () => {
  it('Drizzle schema matches the TrailBase migration, and every table is STRICT', async () => {
    const { sqlite } = await freshDb()
    for (const name of Object.keys(TABLES) as TableName[]) {
      const sqlName = SQL_NAMES[name]
      const info = sqlite.exec(`PRAGMA table_info(${sqlName})`)[0].values.map((r) => ({
        name: String(r[1]),
        type: String(r[2]),
        notNull: r[3] === 1,
        pk: r[5] === 1,
      }))
      const cols = Object.values(getTableColumns(TABLES[name])).map((c) => ({
        name: c.name,
        type: SQL_TYPE[c.columnType],
        notNull: c.notNull || c.primary,
        pk: c.primary,
      }))
      const norm = (xs: typeof info) => [...xs].sort((a, b) => a.name.localeCompare(b.name))
      expect(norm(cols.map((c) => ({ ...c, notNull: c.pk ? false : c.notNull }))), sqlName).toEqual(
        norm(info.map((c) => ({ ...c, notNull: c.pk ? false : c.notNull }))),
      )
      const strict = sqlite.exec(`SELECT strict FROM pragma_table_list WHERE name = '${sqlName}'`)[0].values[0][0]
      expect(strict, `${sqlName} is STRICT`).toBe(1)
    }
  })
})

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

describe('browser database', () => {
  it('saves and loads the same state through Drizzle', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-15T10:00:00+08:00'))
    const { db } = await freshDb()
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
    const save = (next: TrackerState) => {
      const snap = toSnapshot(next)
      applyChanges(db, diff(saved, snap))
      saved = snap
    }
    save(s)
    expect(fromSnapshot(loadAll(db))).toEqual(s)

    // Edits, removals and a new month go through as small changes
    vi.setSystemTime(new Date('2027-01-05T10:00:00+08:00'))
    const firstBill = s.rows[0].id
    s = change(s, (d) => {
      d.months['2026-12'].bills[firstBill].paid = true
      createMonth(d, '2027-01')
      removeBill(d, d.rows[3].id)
    })
    const changes = diff(saved, toSnapshot(s))
    expect(isEmpty(changes)).toBe(false)
    save(s)
    expect(fromSnapshot(loadAll(db))).toEqual(s)
    expect(isEmpty(diff(loadAll(db), toSnapshot(s)))).toBe(true)
  })

  it('stores money as integer cents', async () => {
    const { db } = await freshDb()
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
    applyChanges(db, diff(emptySnapshot(), snap))
    expect(fromSnapshot(loadAll(db))).toEqual(s)
  })
})
