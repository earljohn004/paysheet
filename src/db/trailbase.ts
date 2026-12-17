/**
 * Storage on a TrailBase server, through its record APIs.
 *
 * Not switched on in the app yet. The server gets its tables and record APIs from the
 * Dockerfile deploy (see docs/schema.md). To use it: sign in, then return this repository
 * from openRepository() instead of the browser one (src/db/index.ts).
 */
import { getTableColumns, type Column } from 'drizzle-orm'
import type { Client } from 'trailbase'
import { TABLE_ORDER, type ChangeSet } from './diff'
import type { PaysheetRepository } from './repository'
import { SQL_NAMES, TABLES, type Snapshot, type TableName } from './schema'

type Json = Record<string, unknown>

/** Uses Drizzle's column list to turn {defaultAmount: 1, archived: true} into {default_amount: 1, archived: 1} */
function columns(name: TableName) {
  return Object.entries(getTableColumns(TABLES[name])) as [string, Column][]
}

function toRecord(name: TableName, row: Json): Json {
  const out: Json = {}
  for (const [key, col] of columns(name)) {
    const v = row[key]
    out[col.name] = col.dataType === 'boolean' ? (v ? 1 : 0) : v
  }
  return out
}

function fromRecord(name: TableName, rec: Json): Json {
  const out: Json = {}
  for (const [key, col] of columns(name)) {
    const v = rec[col.name]
    out[key] = col.dataType === 'boolean' ? !!v : (v ?? null)
  }
  return out
}

export class TrailBaseRepository implements PaysheetRepository {
  readonly label = 'TrailBase'
  private readonly client: Client

  /** `client` should already be signed in (client.login(...)). */
  constructor(client: Client) {
    this.client = client
  }

  async load(): Promise<Snapshot> {
    const out = {} as Record<TableName, Json[]>
    for (const name of TABLE_ORDER) {
      const api = this.client.records<Json>(SQL_NAMES[name])
      const rows: Json[] = []
      let cursor: string | undefined
      for (;;) {
        const page = await api.list({ pagination: { limit: 1024, cursor } })
        rows.push(...page.records.map((r) => fromRecord(name, r)))
        if (!page.cursor || page.records.length === 0) break
        cursor = page.cursor
      }
      out[name] = rows
    }
    return out as unknown as Snapshot
  }

  /** Record APIs have no cross-table transaction, so writes go parents first and removes children first. */
  async apply(changes: ChangeSet): Promise<void> {
    for (const name of [...TABLE_ORDER].reverse()) {
      const api = this.client.records<Json>(SQL_NAMES[name])
      for (const id of changes[name].remove) await api.delete(id)
    }
    for (const name of TABLE_ORDER) {
      const api = this.client.records<Json>(SQL_NAMES[name])
      const inserts = changes[name].insert.map((r) => toRecord(name, r as unknown as Json))
      if (inserts.length) await api.createBulk(inserts)
      for (const r of changes[name].update) {
        const { id, ...rest } = toRecord(name, r as unknown as Json)
        await api.update(id as number, rest)
      }
    }
  }
}

/** Example: connect and sign in. Call from a sign-in screen once there is one. */
export async function connectTrailBase(url: string, email: string, password: string) {
  const { initClient } = await import('trailbase')
  const client = initClient(url)
  await client.login(email, password)
  return new TrailBaseRepository(client)
}
