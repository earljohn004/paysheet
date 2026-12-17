# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Paysheet is a React 19 + Vite SPA port of a Google Sheets monthly bills tracker (PHP and SGD).
Published to GitHub Pages at https://earljohn004.github.io/paysheet/ (Vite `base: '/paysheet/'`) by
`.github/workflows/pages.yml` on every push to `main`; `ci.yml` runs lint, test and build on PRs.
The page is public: no real amounts or personal data belong in the repo (seed data in
`src/state.ts` is labels only).

## Commands

```
pnpm install
pnpm dev                             # Vite dev server
pnpm build                           # tsc -b && vite build → dist/
pnpm lint                            # oxlint (.oxlintrc.json)
pnpm test                            # vitest run
pnpm vitest run -t "<test name>"     # single test
```

## Architecture

**State is one in-memory object, persisted by diffing.** `App.tsx` holds a single `TrackerState`
(`src/types.ts`). Every mutation goes through `update(fn)`: structuredClone → mutate draft →
`syncOpenMonths(prev, draft)` → setState. A save effect converts state to a row `Snapshot`
(`db/mapper.ts`), diffs it against the last saved snapshot (`db/diff.ts`), and queues
`repo.apply(changes)`. Domain rules (creating a month, archiving instead of deleting, open months
following Settings while past months stay frozen) live in `src/state.ts`; `docs/schema.md`
explains them in prose.

**Storage is behind `PaysheetRepository`** (`db/repository.ts`: `load()` + `apply(changeSet)`),
chosen in `openRepository()` (`db/index.ts`):
- `BrowserRepository` (current): sql.js SQLite in WASM, queried via Drizzle, file saved to
  IndexedDB on a 400 ms debounce and on pagehide.
- `TrailBaseRepository` (written, tested against a local v0.37.5 container; not switched on in the app): TrailBase record APIs via the
  `trailbase` client. No cross-table transactions, so removes go children-first and writes
  parents-first using `TABLE_ORDER`.

**One SQL source of truth.** `traildepot/migrations/main/U<timestamp>__*.sql` is what TrailBase runs
server-side, and `db/migrations.ts` bundles the same files with `import.meta.glob` so the browser DB
runs identical SQL (tracked in `_paysheet_migrations`). `db/schema.ts` is a hand-kept Drizzle copy;
`db.test.ts` fails if it drifts from the migration. A schema change = new migration file + matching
`schema.ts` edit.

**Table/ID constraints from TrailBase:** every table is `STRICT` with an `INTEGER PRIMARY KEY`
(required for record APIs). IDs are generated client-side by `uid()` in `state.ts` (time-based
integers, strings in app state, numbers in the DB) so rows never get renumbered between storages.
`TABLES` key order in `schema.ts` is the parent→child order used for writes; keep new tables in
dependency order.

**Live FX rate** is fetched from `open.er-api.com` on load (`fetchRate` in `App.tsx`).

## Backend: TrailBase

Self-hosted TrailBase on Coolify at https://paysheet.spot-locker.com/. Coolify builds the root
`Dockerfile`, which copies `traildepot/migrations/main/` and `traildepot/config.textproto` (record
APIs, sign-ups off) into the depot volume on each start; TrailBase applies new migrations at boot.
Schema and API changes ship by pushing to `main`, not through the admin UI. See `docs/schema.md`.
`.env` is gitignored; never commit or echo it. Use Context7 for TrailBase and library docs.

## Working rules

- Opus plans, Sonnet executes: when dispatching execution agents, pass `model: "sonnet"`.
- Comment style in this repo: short JSDoc / one-line comments stating the rule, plain language.
- PRs are squash-merged, so the PR title becomes the commit on `main`: write it as a
  [Conventional Commit](https://www.conventionalcommits.org/) (`feat:`, `fix:`, `chore:`, `ci:`,
  `docs:`, `refactor:`, `test:`; `!` for breaking). Commits inside a PR need not follow it.
- Stacked PRs: after the lower PR is squash-merged, rebase the next one onto `main`
  (`git rebase --onto main <lower-branch> <branch>`) and force-push, or its diff still shows the
  lower PR's commits.
