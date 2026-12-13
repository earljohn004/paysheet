# Paysheet data schema

The tables are created by one SQL file, `traildepot/migrations/U1797062400__paysheet_schema.sql`.
TrailBase runs it from its `traildepot/migrations/` folder; the web app runs the same file in the
browser (SQLite via sql.js). `src/db/schema.ts` is the Drizzle ORM copy used for typed queries,
and `npm test` checks the two still match.

Every table is `STRICT` and has an `INTEGER PRIMARY KEY`, which is what TrailBase needs to expose
a table as a record API. Ids are made by the app (time-based whole numbers), so a record can be
created in the browser and sent to TrailBase without being renumbered.

## Tables

| Table | One row is | Main columns |
| --- | --- | --- |
| `settings` | The values a new month starts from (always `id = 1`) | `rate` (1 SGD in PHP), `default_income` (SGD) |
| `sections` | A heading on the Bills page, like Fixed | `name`, `position`, `archived` |
| `bill_groups` | A box of bills in one currency, like Singapore | `section_id`, `name`, `currency` (`SGD`/`PHP`), `position`, `archived` |
| `bills` | A bill in Settings (the template for new months) | `group_id`, `label`, `mode` (`monthly`, `fixed`, `card`), `default_amount`, `position`, `archived` |
| `installments` | A card installment plan | `card_bill_id` (nullable), `currency`, `monthly_amount`, `start_month` (`YYYY-MM`), `months`, `item` |
| `months` | One month's entry | `month` (`YYYY-MM`, unique), `income`, `adjustment`, `rate`, `other_sgd_paid`, `other_php_paid`, `created_at` |
| `month_bills` | One bill inside one month | `month_id`, `bill_id` (unique together), `amount`, `currency`, `paid` |

Money columns (`default_income`, `default_amount`, `monthly_amount`, `income`, `adjustment`, `amount`)
are INTEGER cents in the bill's currency: 10.24 SGD is stored as `1024`. The app works in major units
and `src/db/mapper.ts` converts. Exchange rates (`rate`) are REAL.

```
sections 1─* bill_groups 1─* bills 1─* month_bills *─1 months
                               bills 1─* installments (card_bill_id)
```

## How month entries work

- Opening a month that has no entry asks "Create a January 2027 entry?". Saying yes adds a
  `months` row and one `month_bills` row for every bill in Settings that isn't archived.
- What a new month starts with:
  - "Same every month" (`fixed`) bills: their `default_amount`.
  - "Type each month" (`monthly`) bills: 0.
  - Card (`card`) bills: no stored amount; they add up that card's `installments` charged in the month.
  - `income` from `settings.default_income`, `adjustment` 0, `rate` from `settings.rate`.
- After that the month keeps its own values. Example: rent is 2500 in December 2026. Set it to
  2800 in Settings in February 2027 (or type 2800 in February) and December still shows 2500.
- This month and later months still follow Settings where you haven't changed them: a new bill
  is added to them, a new default amount, income or rate replaces the old one if the month still
  had the old value, and a removed bill leaves them unless it's already marked paid. Months that
  are over never change.
- Removing a bill, group or section that past months use sets `archived = 1` instead of deleting
  it, so history still shows it.
- `month_bills.currency` records the currency an amount was typed in, so moving a bill to a group
  in another currency doesn't change what past months mean.

## Setting it up on TrailBase

1. Copy the migration file into the server's `traildepot/migrations/` and restart TrailBase
   (or send it `SIGHUP`).
2. Add a record API for each table in `traildepot/config.textproto`. Paysheet is for one person,
   so allow signed-in users only and turn off public sign-ups in the admin UI:

   ```
   record_apis: [
     { name: "settings"     table_name: "settings"     acl_authenticated: [CREATE, READ, UPDATE, DELETE] },
     { name: "sections"     table_name: "sections"     acl_authenticated: [CREATE, READ, UPDATE, DELETE] },
     { name: "bill_groups"  table_name: "bill_groups"  acl_authenticated: [CREATE, READ, UPDATE, DELETE] },
     { name: "bills"        table_name: "bills"        acl_authenticated: [CREATE, READ, UPDATE, DELETE] },
     { name: "installments" table_name: "installments" acl_authenticated: [CREATE, READ, UPDATE, DELETE] },
     { name: "months"       table_name: "months"       acl_authenticated: [CREATE, READ, UPDATE, DELETE] },
     { name: "month_bills"  table_name: "month_bills"  acl_authenticated: [CREATE, READ, UPDATE, DELETE] }
   ]
   ```
3. In the app, `src/db/trailbase.ts` has `TrailBaseRepository` and `connectTrailBase(url, email, password)`.
   Return it from `openRepository()` in `src/db/index.ts` once there is a sign-in screen. It hasn't
   been run against a real server yet.

## Code map

- `src/db/schema.ts`: Drizzle tables and row types.
- `src/db/mapper.ts`: app state to rows and back.
- `src/db/diff.ts`: which rows changed since the last save.
- `src/db/repository.ts`: the storage interface the app talks to.
- `src/db/browser.ts`: storage in this browser (sql.js + Drizzle, saved in IndexedDB).
- `src/db/trailbase.ts`: storage on TrailBase (record APIs), not switched on yet.
- `src/db/db.test.ts`: schema check, month history, save and load.
