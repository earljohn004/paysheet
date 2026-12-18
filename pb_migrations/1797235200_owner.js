/* global migrate, RelationField */
// Every collection gets an `owner` relation to users; API rules show a user only their own rows.
// Existing rows are handed to the single existing user.
const TABLES = ['settings', 'sections', 'bill_groups', 'bills', 'installments', 'months', 'month_bills']
const AUTH = '@request.auth.id != ""'

migrate(
  (app) => {
    let count = 0
    for (const t of TABLES) count += app.findAllRecords(t).length

    // Runs in a transaction: throwing aborts it and the deploy fails.
    let owner = null
    if (count > 0) {
      const users = app.findAllRecords('users')
      if (users.length !== 1) {
        throw new Error(`Existing rows need exactly one user to own them, found ${users.length}`)
      }
      owner = users[0].id
    }

    const usersId = app.findCollectionByNameOrId('users').id
    for (const t of TABLES) {
      const c = app.findCollectionByNameOrId(t)
      c.fields.add(new RelationField({ name: 'owner', collectionId: usersId, maxSelect: 1, required: true }))
      c.listRule = 'owner = @request.auth.id'
      c.viewRule = 'owner = @request.auth.id'
      c.deleteRule = 'owner = @request.auth.id'
      c.createRule = '@request.auth.id != "" && @request.body.owner = @request.auth.id'
      c.updateRule = 'owner = @request.auth.id && @request.body.owner:changed = false'

      if (t === 'months') {
        c.indexes = c.indexes.filter((i) => !i.includes('idx_months_month'))
        c.indexes.push('CREATE UNIQUE INDEX idx_months_owner_month ON months (owner, month)')
      } else if (t === 'settings') {
        // One settings row per user.
        c.indexes.push('CREATE UNIQUE INDEX idx_settings_owner ON settings (owner)')
      } else {
        c.indexes.push(`CREATE INDEX idx_${t}_owner ON ${t} (owner)`)
      }
      app.save(c)

      if (owner) app.db().newQuery('UPDATE ' + t + ' SET owner = {:owner}').bind({ owner }).execute()
    }
  },
  (app) => {
    for (const t of TABLES) {
      const c = app.findCollectionByNameOrId(t)
      c.fields.removeByName('owner')
      c.listRule = AUTH
      c.viewRule = AUTH
      c.createRule = AUTH
      c.updateRule = AUTH
      c.deleteRule = AUTH
      c.indexes = c.indexes.filter((i) => !i.includes(`idx_${t}_owner`) && !i.includes('idx_months_owner_month'))
      if (t === 'months') c.indexes.push('CREATE UNIQUE INDEX idx_months_month ON months (month)')
      app.save(c)
    }
  },
)
