/* global migrate, NumberField */
// Day of the month (1-31) a bill is due; 0 means no due day.
migrate(
  (app) => {
    const bills = app.findCollectionByNameOrId('bills')
    bills.fields.add(new NumberField({ name: 'due_day', min: 0, max: 31, onlyInt: true }))
    app.save(bills)
  },
  (app) => {
    const bills = app.findCollectionByNameOrId('bills')
    bills.fields.removeByName('due_day')
    app.save(bills)
  },
)
