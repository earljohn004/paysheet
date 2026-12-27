# Paysheet

A monthly bills tracker in PHP and SGD. Live at https://earljohn004.github.io/paysheet/

[![Demo: tapping a bill's checkbox marks it paid, the row turns dark and the amount left to pay drops to zero](docs/demo/paysheet.gif)](docs/demo/paysheet.mp4)

- Each month is its own entry. Opening a month with no entry asks to create it; the new entry copies
  your bills, "Same every month" amounts, income and rate from Settings and keeps them, so changes
  later don't rewrite history.
- Tap a bill to mark it paid. Card bills add up the installments linked to them.
- Data is stored on a self-hosted PocketBase server; sign in to use the app. No amounts live in this repo. See [docs/schema.md](docs/schema.md).

## Develop

```
pnpm install
pnpm dev
pnpm test        # schema matches migration, month history, save and load
pnpm build      # output in dist/, served from /paysheet/
```

## Contributing

Issues and pull requests are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md) for running PocketBase
locally, the PR checklist and how to split big changes into stacked PRs.

## License

[MIT](LICENSE.txt). Fork it, change it and run it as your own.
