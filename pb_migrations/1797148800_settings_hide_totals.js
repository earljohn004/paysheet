/* global migrate, BoolField */
// Remembers whether the Net / Income / Expenses figures on the Bills page are hidden.
migrate(
  (app) => {
    const settings = app.findCollectionByNameOrId('settings')
    settings.fields.add(new BoolField({ name: 'hide_totals' }))
    app.save(settings)
  },
  (app) => {
    const settings = app.findCollectionByNameOrId('settings')
    settings.fields.removeByName('hide_totals')
    app.save(settings)
  },
)
