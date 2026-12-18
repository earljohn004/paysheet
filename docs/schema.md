# Paysheet data schema

The collections are created by the PocketBase JS migration `pb_migrations/1797062400_paysheet_schema.js`; later files add columns (`1797148800_settings_hide_totals.js`) and per-user ownership (`1797235200_owner.js`).
PocketBase applies new files from `pb_migrations/` in file name order (`migrate up`; production gets this from the Pages workflow, see below). `src/lib/db/schema.ts` is
the app's copy (row types, `COLLECTIONS`, `FIELDS`), and `pnpm test` checks the two still match.

Ids are made by the app (time-based whole numbers, 16 digits), so a record can be created in the
browser without being renumbered. Every collection's `id` field is overridden to the pattern
`^[0-9]+$` (length 1-20), so the server accepts them. The app and `Snapshot` use numbers; PocketBase
stores them as strings.

Field types: money is integer cents (`number`, whole numbers only), rates are `number`, flags are
`bool`, currency and mode are `select`, and foreign keys are single `relation` fields.

## Tables

Each table below is a base collection.

| Table | One row is | Main columns |
| --- | --- | --- |
| `settings` | The values a new month starts from (one row per user) | `rate` (1 SGD in PHP), `default_income` (SGD), `hide_totals` (masks Net, Income and Expenses on Bills) |
| `sections` | A heading on the Bills page, like Fixed | `name`, `position`, `archived` |
| `bill_groups` | A box of bills in one currency, like Singapore | `section_id`, `name`, `currency` (`SGD`/`PHP`), `position`, `archived` |
| `bills` | A bill in Settings (the template for new months) | `group_id`, `label`, `mode` (`monthly`, `fixed`, `card`), `default_amount`, `position`, `archived` |
| `installments` | A card installment plan | `card_bill_id` (nullable), `currency`, `monthly_amount`, `start_month` (`YYYY-MM`), `months`, `item` |
| `months` | One month's entry | `month` (`YYYY-MM`, unique per user), `income`, `adjustment`, `rate`, `other_sgd_paid`, `other_php_paid`, `created_at` |
| `month_bills` | One bill inside one month | `month_id`, `bill_id` (unique together), `amount`, `currency`, `paid` |

Money columns (`default_income`, `default_amount`, `monthly_amount`, `income`, `adjustment`, `amount`)
are whole-number cents in the bill's currency: 10.24 SGD is stored as `1024`. The app works in major units
and `src/lib/db/mapper.ts` converts. Exchange rates (`rate`) are plain numbers.

```
sections 1─* bill_groups 1─* bills 1─* month_bills *─1 months
                               bills 1─* installments (card_bill_id)
```

## Ownership

`1797235200_owner.js` adds a required `owner` relation to `users` on every collection (not in `FIELDS`;
the app sets it on create, see `OWNER_FIELD`). The API rules let a user list, view, update and delete only
rows where `owner = @request.auth.id`; create requires `@request.body.owner = @request.auth.id`, and update
can't change `owner`. `settings` has a unique index on `owner` (one settings row per user) and `months` is
unique on `(owner, month)`. The migration gives every existing row to the single existing user and fails
(so the deploy fails) if rows exist and there isn't exactly one user.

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
- Removing a bill, group or section that past months use sets `archived` to true instead of deleting
  it, so history still shows it.
- `month_bills.currency` records the currency an amount was typed in, so moving a bill to a group
  in another currency doesn't change what past months mean.

## Setting it up on PocketBase

The server is PocketBase v0.42.2 at https://pocketbase.sargsrank.com, a Coolify one-click service
(image `ghcr.io/coollabsio/pocketbase:0.42.2`, volumes `pocketbase-data` at `/app/pb_data` and
`pocketbase-hooks` at `/app/pb_hooks`). It is not built from this repo. The root `Dockerfile` is the same
image plus `pb_migrations/`, used for running PocketBase locally (see CONTRIBUTING.md).

The first migration creates the 7 collections, sets every API rule to `@request.auth.id != ""`
(signed-in users only; the owner migration narrows this to own rows), sets `users.createRule = null` (no public sign-ups) and turns on the batch API
(max 1000 requests). The one user is created by hand in the dashboard (`/_/`, `users` > New record).
PocketBase allows any origin (CORS) by default; access is controlled by sign-in.

Schema changes ship by pushing a new `pb_migrations/<unix ts>_*.js` file with the matching `schema.ts`
edit. Don't edit collections in the dashboard: they would drift from the repo.

### How migrations reach production

`scripts/pocketbase-migrate.sh` does the work over SSH, in two modes:

- **`apply`**: the "Apply PocketBase migrations" step in `.github/workflows/pages.yml`, only on `main`
  (after the tests, before the build). It streams `pb_migrations/` into the PocketBase container with
  `docker cp`, runs `/app/pocketbase migrate up` and restarts the container unless it reported nothing new
  (a running server caches its collections). Applied migrations are recorded in `pb_data`, so re-running is
  a no-op.
- **`dry-run`**: the `pocketbase-dry-run` job in `.github/workflows/ci.yml`, on pull requests from this
  repo (forks and Dependabot get no secrets, so it is skipped). It checks the SSH login and that
  `docker ps --filter name=pocketbase` matches exactly one container, and lists the migration files the
  server doesn't have yet. It copies and changes nothing.

Both fail if the container filter doesn't match exactly one container.

Secrets it needs, stored in the GitHub environment `production` (both jobs declare `environment: production`; its deployment branch rules must not block pull request refs, or the dry run can't read them):

| Secret | Value |
| --- | --- |
| `PB_SSH_HOST` | The VPS IP, or a DNS-only (grey cloud) host name. Not `pocketbase.sargsrank.com`: Cloudflare proxies it and doesn't forward port 22 |
| `PB_SSH_USER` | A user in the `docker` group (that is root-equivalent: use a dedicated one) |
| `PB_SSH_KEY` | Private key for that user only, nothing else uses it |
| `PB_SSH_KNOWN_HOSTS` | The VPS host key line (`ssh-keyscan -t ed25519 <value of PB_SSH_HOST>`, checked by hand), so the host is pinned; its first word must equal `PB_SSH_HOST` |

In the app, `VITE_POCKETBASE_URL` sets the server (default https://pocketbase.sargsrank.com). The
session is kept in localStorage; `openRepository()` refreshes it first, and an expired session goes
back to the sign-in screen.

## Code map

- `pb_migrations/`: `1797062400_paysheet_schema.js` creates the collections and API rules; later files alter them.
- `src/lib/db/schema.ts`: row types, `COLLECTIONS` (parent to child, the write order), `FIELDS` (row key to PocketBase field name).
- `src/lib/db/migration.test.ts`: fails if the migration's fields drift from `FIELDS`.
- `src/lib/db/mapper.ts`: app state to rows and back (money to cents).
- `src/lib/db/diff.ts`: which rows changed since the last save.
- `src/lib/db/repository.ts`: the storage interface the app talks to.
- `src/lib/db/pocketbase.ts`: `PocketBaseRepository`. `load()` reads every collection; `apply()` sends one batch request (one server transaction): removes children first, then creates and updates parents first.
- `src/lib/db/index.ts`: `isSignedIn`, `signIn`, `signOut`, `openRepository`.
- `src/features/auth/components/sign-in.tsx`: the sign-in screen.
