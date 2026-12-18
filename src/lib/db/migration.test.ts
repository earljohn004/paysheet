/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { COLLECTIONS, FIELDS, type TableName } from './schema'

interface Config {
  name: string
  fields: { name: string; pattern?: string }[]
  [rule: string]: unknown
}

function runMigration() {
  const source = readFileSync(
    new URL('../../../pb_migrations/1797062400_paysheet_schema.js', import.meta.url),
    'utf8',
  )
  const saved: Config[] = []
  const users = { id: 'users_id', name: 'users', createRule: '' as string | null }
  const settings = { batch: {} as Record<string, unknown> }
  class Collection {
    config: Config
    constructor(config: Config) {
      this.config = config
    }
  }
  let up: (app: unknown) => void = () => {}
  const migrate = (fn: (app: unknown) => void) => {
    up = fn
  }
  const app = {
    save: (x: unknown) => {
      if (x instanceof Collection) saved.push(x.config)
    },
    findCollectionByNameOrId: (name: string) =>
      name === 'users' ? users : { id: name + '_id', name },
    settings: () => settings,
  }
  new Function('migrate', 'Collection', source)(migrate, Collection)
  up(app)
  return { saved, users, settings }
}

describe('pb_migrations schema', () => {
  const { saved, users, settings } = runMigration()

  it('creates the collections in parent-first order', () => {
    expect(saved.map((c) => c.name)).toEqual(Object.values(COLLECTIONS))
  })

  it('has exactly the fields in FIELDS, with numeric ids', () => {
    for (const table of Object.keys(COLLECTIONS) as TableName[]) {
      const c = saved.find((s) => s.name === COLLECTIONS[table])!
      expect(c.fields.map((f) => f.name).sort()).toEqual(Object.values(FIELDS[table]).sort())
      expect(c.fields.find((f) => f.name === 'id')?.pattern).toBe('^[0-9]+$')
    }
  })

  it('requires auth for every rule', () => {
    for (const c of saved) {
      for (const rule of ['listRule', 'viewRule', 'createRule', 'updateRule', 'deleteRule']) {
        expect(c[rule]).toBe('@request.auth.id != ""')
      }
    }
  })

  it('closes sign-ups and enables batch', () => {
    expect(users.createRule).toBeNull()
    expect(settings.batch.enabled).toBe(true)
  })
})
