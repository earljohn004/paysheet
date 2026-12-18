/** Storage on the PocketBase server (collections come from pb_migrations/). */
import PocketBase from 'pocketbase'
import { TABLE_ORDER, type ChangeSet } from './diff'
import type { PaysheetRepository } from './repository'
import { COLLECTIONS, FIELDS, ID_KEYS, OWNER_FIELD, type Snapshot, type TableName } from './schema'

type Json = Record<string, unknown>

/** One shared client; its session lives in localStorage. */
export const pb = new PocketBase(import.meta.env.VITE_POCKETBASE_URL ?? 'https://pocketbase.sargsrank.com')
// Loads and queued saves overlap; the SDK would otherwise cancel the earlier request.
pb.autoCancellation(false)

/** Row → record body: field names from FIELDS, ids as strings, null relations as ''. */
export function toRecord(name: TableName, row: object): Json {
  const out: Json = {}
  for (const [key, field] of Object.entries(FIELDS[name])) {
    const v = (row as Json)[key]
    out[field] = ID_KEYS.has(key) ? (v == null ? '' : String(v)) : v
  }
  return out
}

/** Record → row: only the FIELDS keys, ids back to numbers, '' relations to null. */
export function fromRecord(name: TableName, rec: Json): Json {
  const out: Json = {}
  for (const [key, field] of Object.entries(FIELDS[name])) {
    const v = rec[field]
    out[key] = ID_KEYS.has(key) ? (v == null || v === '' ? null : Number(v)) : v
  }
  return out
}

export class PocketBaseRepository implements PaysheetRepository {
  readonly label = 'PocketBase'
  private readonly client: PocketBase

  /** `client` should already be signed in. */
  constructor(client: PocketBase) {
    this.client = client
  }

  async load(): Promise<Snapshot> {
    const out = {} as Record<TableName, Json[]>
    for (const name of TABLE_ORDER) {
      const recs = await this.client.collection(COLLECTIONS[name]).getFullList<Json>({ batch: 500 })
      out[name] = recs.map((r) => fromRecord(name, r))
    }
    return out as unknown as Snapshot
  }

  // The batch is one server transaction; order still matters because relations are checked per request.
  // ponytail: a change set over the server's batch maxRequests (1000) fails whole; chunk if that's ever hit.
  async apply(changes: ChangeSet): Promise<void> {
    const owner = this.client.authStore.record?.id
    if (!owner && TABLE_ORDER.some((name) => changes[name].insert.length)) throw new Error('Not signed in')
    const batch = this.client.createBatch()
    let queued = 0
    for (const name of [...TABLE_ORDER].reverse()) {
      for (const id of changes[name].remove) {
        batch.collection(COLLECTIONS[name]).delete(String(id))
        queued++
      }
    }
    for (const name of TABLE_ORDER) {
      const sub = batch.collection(COLLECTIONS[name])
      for (const r of changes[name].insert) {
        sub.create({ ...toRecord(name, r), [OWNER_FIELD]: owner })
        queued++
      }
      for (const r of changes[name].update) {
        const { id, ...body } = toRecord(name, r)
        sub.update(id as string, body)
        queued++
      }
    }
    if (queued) await batch.send()
  }
}
