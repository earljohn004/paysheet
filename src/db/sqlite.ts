/** SQLite work shared by the browser storage and the tests. */
import { inArray } from 'drizzle-orm'
import type { SQLJsDatabase } from 'drizzle-orm/sql-js'
import type { SQLiteTable } from 'drizzle-orm/sqlite-core'
import type { Database } from 'sql.js'
import { TABLE_ORDER, type ChangeSet } from './diff'
import { TABLES, type Snapshot } from './schema'

/** Runs migration files this database hasn't seen yet (TrailBase keeps its own list). */
export function migrate(sqlite: Database, migrations: { name: string; sql: string }[]) {
  sqlite.run('CREATE TABLE IF NOT EXISTS _paysheet_migrations (name TEXT PRIMARY KEY, applied_at INTEGER NOT NULL)')
  const done = new Set(
    (sqlite.exec('SELECT name FROM _paysheet_migrations')[0]?.values ?? []).map((r) => String(r[0])),
  )
  for (const m of migrations) {
    if (done.has(m.name)) continue
    sqlite.run('BEGIN')
    try {
      sqlite.exec(m.sql)
      sqlite.run('INSERT INTO _paysheet_migrations (name, applied_at) VALUES (?, unixepoch())', [m.name])
      sqlite.run('COMMIT')
    } catch (e) {
      sqlite.run('ROLLBACK')
      throw e
    }
  }
}

export function loadAll(db: SQLJsDatabase): Snapshot {
  const out = {} as Record<string, unknown[]>
  for (const name of TABLE_ORDER) out[name] = db.select().from(TABLES[name] as SQLiteTable).all()
  return out as unknown as Snapshot
}

/** One transaction: removes (children first), then inserts and updates (parents first). */
export function applyChanges(db: SQLJsDatabase, changes: ChangeSet) {
  db.transaction((tx) => {
    for (const name of [...TABLE_ORDER].reverse()) {
      const ids = changes[name].remove
      const table = TABLES[name]
      if (ids.length) tx.delete(table).where(inArray(table.id, ids)).run()
    }
    for (const name of TABLE_ORDER) {
      const table = TABLES[name] as SQLiteTable & typeof TABLES.sections
      for (const row of [...changes[name].insert, ...changes[name].update]) {
        tx.insert(table)
          .values(row as never)
          .onConflictDoUpdate({ target: table.id, set: row as never })
          .run()
      }
    }
  })
}
