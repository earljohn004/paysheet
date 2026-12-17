/**
 * Storage in this browser: a real SQLite database (sql.js, WebAssembly) using the
 * same tables as TrailBase, queried through Drizzle, and saved to IndexedDB.
 * Nothing leaves the device.
 */
import { drizzle, type SQLJsDatabase } from 'drizzle-orm/sql-js'
import initSqlJs, { type Database } from 'sql.js'
import wasmUrl from 'sql.js/dist/sql-wasm.wasm?url'
import type { ChangeSet } from './diff'
import { MIGRATIONS } from './migrations'
import type { PaysheetRepository } from './repository'
import type { Snapshot } from './schema'
import { applyChanges, loadAll, migrate } from './sqlite'

const IDB_NAME = 'paysheet'
const IDB_STORE = 'files'
const IDB_KEY = 'paysheet-v2.sqlite'

function idb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, 1)
    req.onupgradeneeded = () => req.result.createObjectStore(IDB_STORE)
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

async function readFile(): Promise<Uint8Array | undefined> {
  const db = await idb()
  return new Promise((resolve, reject) => {
    const req = db.transaction(IDB_STORE).objectStore(IDB_STORE).get(IDB_KEY)
    req.onsuccess = () => resolve(req.result as Uint8Array | undefined)
    req.onerror = () => reject(req.error)
  })
}

async function writeFile(bytes: Uint8Array): Promise<void> {
  const db = await idb()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readwrite')
    tx.objectStore(IDB_STORE).put(bytes, IDB_KEY)
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
  })
}

export class BrowserRepository implements PaysheetRepository {
  readonly label = 'this browser'
  private saveTimer: ReturnType<typeof setTimeout> | undefined
  private readonly sqlite: Database
  private readonly db: SQLJsDatabase

  private constructor(sqlite: Database) {
    this.sqlite = sqlite
    this.db = drizzle(sqlite)
    const flush = () => {
      if (this.saveTimer) this.persist()
    }
    window.addEventListener('pagehide', flush)
    document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && flush())
  }

  static async open(): Promise<BrowserRepository> {
    const SQL = await initSqlJs({ locateFile: () => wasmUrl })
    const bytes = await readFile().catch(() => undefined)
    const sqlite = bytes ? new SQL.Database(bytes) : new SQL.Database()
    sqlite.run('PRAGMA foreign_keys = ON')
    migrate(sqlite, MIGRATIONS)
    return new BrowserRepository(sqlite)
  }

  async load(): Promise<Snapshot> {
    return loadAll(this.db)
  }

  async apply(changes: ChangeSet): Promise<void> {
    applyChanges(this.db, changes)
    this.schedulePersist()
  }

  private schedulePersist() {
    clearTimeout(this.saveTimer)
    this.saveTimer = setTimeout(() => this.persist(), 400)
  }

  private persist() {
    clearTimeout(this.saveTimer)
    this.saveTimer = undefined
    void writeFile(this.sqlite.export()).catch((e) => console.error('Could not save to IndexedDB', e))
  }
}
