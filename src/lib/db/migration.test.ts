/// <reference types="node" />
import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { COLLECTIONS, FIELDS, OWNER_FIELD, type TableName } from './schema'

interface Field {
  name: string
  pattern?: string
  type?: string
  collectionId?: string
  required?: boolean
}
interface Config {
  name: string
  id: string
  fields: Field[] & { add: (f: Field) => void; removeByName: (name: string) => void }
  indexes: string[]
  [rule: string]: unknown
}

interface Input {
  /** Rows in every table. */
  rows?: number
  userIds?: string[]
}

function runMigration({ rows = 0, userIds = [] }: Input = {}) {
  const dir = new URL('../../../pb_migrations/', import.meta.url)
  const files = readdirSync(dir).filter((f) => f.endsWith('.js')).sort()
  const saved: Config[] = []
  const queries: { sql: string; params: Record<string, unknown> }[] = []
  const users = { id: 'users_id', name: 'users', createRule: '' as string | null }
  const settings = { batch: {} as Record<string, unknown> }
  class Collection {
    config: Config
    constructor(config: Config) {
      this.config = config
      config.id = config.name + '_id'
      config.fields.add = (f) => config.fields.push(f)
      config.fields.removeByName = (name) => {
        config.fields.splice(0, config.fields.length, ...config.fields.filter((f) => f.name !== name))
      }
    }
  }
  class BoolField {
    name: string
    constructor(config: { name: string }) {
      this.name = config.name
    }
  }
  class NumberField {
    constructor(config: Field) {
      Object.assign(this, { type: 'number', ...config })
    }
  }
  class RelationField {
    constructor(config: Field) {
      Object.assign(this, { type: 'relation', ...config })
    }
  }
  let up: (app: unknown) => void = () => {}
  const migrate = (fn: (app: unknown) => void) => {
    up = fn
  }
  const app = {
    save: (x: unknown) => {
      const config = x instanceof Collection ? x.config : (x as Config)
      if ('fields' in config && !saved.includes(config)) saved.push(config)
    },
    findCollectionByNameOrId: (name: string) =>
      name === 'users' ? users : (saved.find((c) => c.name === name) ?? { id: name + '_id', name }),
    findAllRecords: (name: string) =>
      name === 'users' ? userIds.map((id) => ({ id })) : Array.from({ length: rows }, () => ({})),
    db: () => ({
      newQuery: (sql: string) => ({
        bind: (params: Record<string, unknown>) => ({ execute: () => queries.push({ sql, params }) }),
      }),
    }),
    settings: () => settings,
  }
  for (const file of files) {
    const source = readFileSync(new URL(file, dir), 'utf8')
    new Function('migrate', 'Collection', 'BoolField', 'NumberField', 'RelationField', source)(
      migrate,
      Collection,
      BoolField,
      NumberField,
      RelationField,
    )
    up(app)
  }
  return { saved, users, settings, queries }
}

const tables = Object.keys(COLLECTIONS) as TableName[]

describe('pb_migrations schema', () => {
  const { saved, users, settings } = runMigration()
  const byName = (name: string) => saved.find((s) => s.name === name)!

  it('creates the collections in parent-first order', () => {
    expect(saved.map((c) => c.name)).toEqual(Object.values(COLLECTIONS))
  })

  it('has exactly the fields in FIELDS plus owner, with numeric ids', () => {
    for (const table of tables) {
      const c = byName(COLLECTIONS[table])
      expect(c.fields.map((f) => f.name).sort()).toEqual([...Object.values(FIELDS[table]), OWNER_FIELD].sort())
      expect(c.fields.find((f) => f.name === 'id')?.pattern).toBe('^[0-9]+$')
      const owner = c.fields.find((f) => f.name === OWNER_FIELD)
      expect(owner).toMatchObject({ type: 'relation', collectionId: users.id, required: true })
    }
  })

  it('limits every collection to its owner', () => {
    for (const c of saved) {
      expect(c.listRule).toBe('owner = @request.auth.id')
      expect(c.viewRule).toBe('owner = @request.auth.id')
      expect(c.deleteRule).toBe('owner = @request.auth.id')
      expect(c.createRule).toBe('@request.auth.id != "" && @request.body.owner = @request.auth.id')
      expect(c.updateRule).toBe('owner = @request.auth.id && @request.body.owner:changed = false')
    }
  })

  it('keeps months unique per user and settings to one row per user', () => {
    expect(byName('months').indexes).toContain('CREATE UNIQUE INDEX idx_months_owner_month ON months (owner, month)')
    expect(byName('months').indexes.some((i) => i.includes('idx_months_month'))).toBe(false)
    expect(byName('settings').indexes).toContain('CREATE UNIQUE INDEX idx_settings_owner ON settings (owner)')
  })

  it('closes sign-ups and enables batch', () => {
    expect(users.createRule).toBeNull()
    expect(settings.batch.enabled).toBe(true)
  })
})

describe('owner backfill', () => {
  it('gives every table to the single existing user', () => {
    const { queries } = runMigration({ rows: 2, userIds: ['42'] })
    expect(queries.map((q) => q.sql)).toEqual(
      Object.values(COLLECTIONS).map((t) => `UPDATE ${t} SET owner = {:owner}`),
    )
    expect(queries.every((q) => q.params.owner === '42')).toBe(true)
  })

  it('fails when rows exist and there is not exactly one user', () => {
    expect(() => runMigration({ rows: 1, userIds: [] })).toThrow(/found 0/)
    expect(() => runMigration({ rows: 1, userIds: ['1', '2'] })).toThrow(/found 2/)
  })

  it('skips the backfill on an empty database', () => {
    expect(runMigration().queries).toEqual([])
  })
})
