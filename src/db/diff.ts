/** Works out which rows changed between two snapshots, table by table. */
import { COLLECTIONS, type Snapshot, type TableName } from './schema'

export interface TableChanges<R> {
  insert: R[]
  update: R[]
  remove: number[]
}
export type ChangeSet = { [K in TableName]: TableChanges<Snapshot[K][number]> }

/** Parents first: insert and update in this order, remove in reverse. */
export const TABLE_ORDER = Object.keys(COLLECTIONS) as TableName[]

function tableDiff<R extends { id: number }>(prev: R[], next: R[]): TableChanges<R> {
  const before = new Map(prev.map((r) => [r.id, r]))
  const after = new Set(next.map((r) => r.id))
  const out: TableChanges<R> = { insert: [], update: [], remove: [] }
  for (const r of next) {
    const old = before.get(r.id)
    if (!old) out.insert.push(r)
    else if (JSON.stringify(old) !== JSON.stringify(r)) out.update.push(r)
  }
  for (const id of before.keys()) if (!after.has(id)) out.remove.push(id)
  return out
}

export function diff(prev: Snapshot, next: Snapshot): ChangeSet {
  const out = {} as Record<TableName, TableChanges<{ id: number }>>
  for (const t of TABLE_ORDER) out[t] = tableDiff<{ id: number }>(prev[t], next[t])
  return out as ChangeSet
}

export const isEmpty = (c: ChangeSet) =>
  TABLE_ORDER.every((t) => !c[t].insert.length && !c[t].update.length && !c[t].remove.length)
