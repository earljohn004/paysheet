# Paysheet

A monthly bills tracker in PHP and SGD. Live at https://earljohn004.github.io/paysheet/

- Each month is its own entry. Opening a month with no entry asks to create it; the new entry copies
  your bills, "Same every month" amounts, income and rate from Settings and keeps them, so changes
  later don't rewrite history.
- Tap a bill to mark it paid. Card bills add up the installments linked to them.
- Data is saved in this browser only (SQLite in IndexedDB). No amounts live in this repo.
- The database schema is ready for TrailBase: see [docs/schema.md](docs/schema.md).

## Develop

```
npm install
npm run dev
npm test        # schema matches migration, month history, save and load
npm run build   # output in dist/, served from /paysheet/
```
