/* global migrate, Collection */
// Paysheet schema. PocketBase applies files in pb_migrations/ in name order at boot.
// Ids are the app's own numeric uid()s (strings on the server), so rows keep their ids everywhere.
// Money is integer cents (10.24 SGD = 1024); the app converts at the DB boundary.

migrate(
  (app) => {
    const AUTH = '@request.auth.id != ""'
    const id = {
      name: 'id', type: 'text', primaryKey: true, system: true, required: true,
      min: 1, max: 20, pattern: '^[0-9]+$', autogeneratePattern: '',
    }
    const int = (name) => ({ name, type: 'number', onlyInt: true })
    const bool = (name) => ({ name, type: 'bool' })
    const text = (name, extra) => ({ name, type: 'text', ...extra })
    const currency = { name: 'currency', type: 'select', values: ['SGD', 'PHP'], maxSelect: 1 }
    const month = (name) => text(name, { pattern: '^[0-9]{4}-[01][0-9]$' })
    // Parents are saved first, so their ids exist when a child links to them.
    const rel = (name, parent, extra) => ({
      name, type: 'relation', collectionId: app.findCollectionByNameOrId(parent).id,
      maxSelect: 1, ...extra,
    })

    const create = (name, fields, indexes) =>
      app.save(new Collection({
        type: 'base', name, fields: [id, ...fields], indexes: indexes || [],
        listRule: AUTH, viewRule: AUTH, createRule: AUTH, updateRule: AUTH, deleteRule: AUTH,
      }))

    // One row: values used when a new month entry is created.
    create('settings', [
      { name: 'rate', type: 'number' }, // 1 SGD in PHP
      int('default_income'), // SGD cents
    ])

    // Headings on the Bills page, like "Fixed".
    create('sections', [text('name'), int('position'), bool('archived')])

    // A box of bills in one currency, like "Singapore".
    create(
      'bill_groups',
      [rel('section_id', 'sections', { required: true }), text('name'), currency, int('position'), bool('archived')],
      ['CREATE INDEX idx_bill_groups_section ON bill_groups (section_id)'],
    )

    // The bill list in Settings: the template a new month entry is copied from.
    // A removed bill that months still use is archived, so history keeps it.
    create(
      'bills',
      [
        rel('group_id', 'bill_groups', { required: true }),
        text('label'),
        { name: 'mode', type: 'select', values: ['monthly', 'fixed', 'card'], maxSelect: 1 },
        int('default_amount'), // cents, in the group's currency
        int('position'),
        bool('archived'),
      ],
      ['CREATE INDEX idx_bills_group ON bills (group_id)'],
    )

    // Card installments. Each one adds to its card bill from start_month for `months` months.
    create('installments', [
      text('item'),
      rel('card_bill_id', 'bills'),
      currency,
      int('monthly_amount'), // cents
      month('start_month'),
      int('months'),
      int('position'),
    ])

    // One entry per month ("2027-01"). Made when you open that month and confirm.
    create(
      'months',
      [
        month('month'),
        int('income'), // SGD cents
        int('adjustment'), // SGD cents
        { name: 'rate', type: 'number' }, // 1 SGD in PHP for this month
        bool('other_sgd_paid'), // installments with no card
        bool('other_php_paid'),
        int('created_at'),
      ],
      ['CREATE UNIQUE INDEX idx_months_month ON months (month)'],
    )

    // Each bill's own amount and paid mark in one month. Copied from `bills` when the
    // month is created, then edited on its own, so later changes leave history alone.
    create(
      'month_bills',
      [
        rel('month_id', 'months', { required: true, cascadeDelete: true }),
        rel('bill_id', 'bills', { required: true }),
        int('amount'), // cents; unused for card bills (they sum installments)
        currency,
        bool('paid'),
      ],
      [
        'CREATE UNIQUE INDEX idx_month_bills_month_bill ON month_bills (month_id, bill_id)',
        'CREATE INDEX idx_month_bills_bill ON month_bills (bill_id)',
      ],
    )

    // Accounts are made by hand in the admin UI; no public sign-ups.
    const users = app.findCollectionByNameOrId('users')
    users.createRule = null
    app.save(users)

    // The app saves a whole change set in one request.
    const settings = app.settings()
    settings.batch.enabled = true
    settings.batch.maxRequests = 1000
    settings.batch.timeout = 10
    app.save(settings)
  },
  (app) => {
    for (const name of ['month_bills', 'months', 'installments', 'bills', 'bill_groups', 'sections', 'settings']) {
      app.delete(app.findCollectionByNameOrId(name))
    }
  },
)
