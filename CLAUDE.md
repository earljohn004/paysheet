# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Follow both this file and the contribution rules (PR scope, screenshots, stacked PRs), imported here:
@CONTRIBUTING.md

Paysheet is a React 19 + Vite SPA port of a Google Sheets monthly bills tracker (PHP and SGD).
Published to GitHub Pages at https://earljohn004.github.io/paysheet/ (Vite `base: '/paysheet/'`) by
`.github/workflows/pages.yml` on every push to `main`; `ci.yml` runs lint, test and build on PRs.
The page is public: no real amounts or personal data belong in the repo (seed data in
`src/lib/state.ts` is labels only).

## Commands

```
pnpm install
pnpm dev                             # Vite dev server
pnpm build                           # tsc -b && vite build → dist/
pnpm lint                            # oxlint (.oxlintrc.json); warnings fail it (--deny-warnings)
pnpm test                            # vitest run
pnpm vitest run -t "<test name>"     # single test
```

A Husky `pre-commit` hook runs the tests related to staged `src/` files; `pre-push` runs `pnpm lint`,
`pnpm test` and `pnpm build`, the same checks as CI. `pages.yml` also runs `pnpm test`, so a red `main` doesn't deploy.
DOM tests (hooks, routes) opt in with `// @vitest-environment jsdom` on line 1; the rest run on node. `pnpm install` sets it up through the `prepare` script.

## Architecture

**State is one in-memory object, persisted by diffing.** `useTracker` (`src/hooks/use-tracker.ts`), used by
`src/app/app.tsx`, holds a single `TrackerState` (`src/types/tracker.ts`). Every mutation goes through
`update(fn)`: structuredClone → mutate draft → `syncOpenMonths(prev, draft)` → setState. Its save
effect converts state to a row `Snapshot`
(`src/lib/db/mapper.ts`), diffs it against the last saved snapshot (`src/lib/db/diff.ts`), and queues
`repo.apply(changes)`. Domain rules (creating a month, archiving instead of deleting, open months
following Settings while past months stay frozen) live in `src/lib/state.ts`; `docs/schema.md`
explains them in prose.

**Storage is behind `PaysheetRepository`** (`src/lib/db/repository.ts`: `load()` + `apply(changeSet)`),
opened by `openRepository()` (`src/lib/db/index.ts`). The only implementation is `PocketBaseRepository`
(`src/lib/db/pocketbase.ts`): `load()` reads each collection with `getFullList`; `apply()` sends one batch
request (one server transaction), removes children-first, then creates/updates parents-first in
`COLLECTIONS` order. Sign-in is required: `src/features/auth/components/sign-in.tsx` + `isSignedIn`/`signIn`/`signOut` in
`src/lib/db/index.ts`; the session persists in localStorage and `openRepository()` refreshes it first
(expired → back to sign-in). Server URL from `VITE_POCKETBASE_URL`. No local copy of the data is
kept in the browser.

**Schema source of truth.** `pb_migrations/<unix ts>_*.js` is what PocketBase runs (`migrate up`).
`src/lib/db/schema.ts` is the app's copy (row types, `COLLECTIONS`, `FIELDS`); `src/lib/db/migration.test.ts` fails
if the migration's fields drift from `FIELDS`. A schema change = new migration file + matching
`schema.ts` edit. Keep new collections in parent→child order in `COLLECTIONS`.

**ID rule:** IDs are generated client-side by `uid()` in `src/lib/state.ts` (time-based, 16 digits; numbers
in `Snapshot`, strings in app state and on the server). Every collection's `id` field is overridden
to pattern `^[0-9]+$`, length 1-20, so PocketBase accepts them.

**Routing.** `src/main.tsx` wraps `<App />` in react-router's `BrowserRouter` (`basename` from
`import.meta.env.BASE_URL`). Routes `/bills`, `/installments`, `/settings` live in `src/app/app.tsx`; `/` and unknown
paths redirect to `/bills`. The selected month stays in state, not the URL. Only `app.tsx` touches the router; features
get callbacks. GitHub Pages has no SPA fallback, so `pages.yml` copies `index.html` to `404.html` and deep links work.

**Live FX rate** is fetched from `open.er-api.com` on load (`fetchLive` in `src/features/rates/hooks/use-live-rate.ts`);
a manual rate follows `setRate` in `src/lib/state.ts`.

### Project structure

Bulletproof React layout:

```
src/
  app/app.tsx             shell: auth gate, header, routes (wires the hooks)
  components/             shared UI (confirm-dialog, month-nav, num-input)
  hooks/                  shared hooks (use-tracker: load/save/update)
  features/<name>/components/   auth, bills, installments, rates, settings
  features/<name>/hooks/        feature logic (rates/use-live-rate)
  lib/state.ts, lib/db/   domain rules, PocketBase repository (+ tests)
  types/tracker.ts        domain types and `Update`
  utils/format.ts         money formatting
```

Components render; logic lives in hooks (`src/hooks`, `features/*/hooks`) and pure functions in `lib/`.
Files and folders are kebab-case. Import across folders with `@/` (= `src/`), relative only within
a folder. Imports flow one way: shared layers (`components`, `hooks`, `lib`, `types`, `utils`) never
import from `features` or `app`; a feature never imports from `app` or another feature. `pnpm lint`
enforces this (`no-restricted-imports` overrides in `.oxlintrc.json`).

## Backend: PocketBase

Self-hosted PocketBase v0.42.2 at https://pocketbase.sargsrank.com, a Coolify one-click service
(`ghcr.io/coollabsio/pocketbase:0.42.2`; volumes `pocketbase-data` → `/app/pb_data`, `pocketbase-hooks` →
`/app/pb_hooks`). It is not built from the repo; the root `Dockerfile` is for local runs. Pushing to
`main` applies new `pb_migrations/` through `scripts/pocketbase-migrate.sh apply` in `pages.yml` (SSH,
`docker cp`, `migrate up`, restart; secrets `PB_SSH_*`); PRs run the same script in `dry-run` mode from
`ci.yml` (connection check only). Schema changes ship through the repo, not the dashboard. Every collection has an `owner` relation to `users` (`OWNER_FIELD` in `src/lib/db/schema.ts`), and
its API rules only let a user see and change their own rows; public sign-ups are off, users are
created by hand in the dashboard (`/_/`). See `docs/schema.md`.
`.env` is gitignored; never commit or echo it. Use Context7 for PocketBase docs (library ids
`/websites/pocketbase_io` and `/pocketbase/js-sdk`).

## Design

"Ledger" look: Inter for headings, big numbers and body (Google Fonts link in
`index.html`), tabular figures for all money. Colours are tokens in `:root` of `src/index.css`; use
them, not hard-coded hex. Component styles live in a `<name>.module.css` beside the component (camelCase keys via
`styles.topRow`, join with `cx()` from `@/utils/cx`, reference shared classes with `:global(.x)`); `index.css` only holds
tokens, the reset and primitives used by several components (`.card`, `.pill`, `.stat`, `.icon-btn`, `.primary-btn`...). The palette is cool slate, chosen to be easy on the eyes (no warm/yellow
paper):

- Surfaces: `--paper #eef1f4` (page), `--card #f9fafb` (off-white, not pure white), `--well #eef1f4`, `--tint #e1e6ec`
- Text and lines: `--ink #1c2430`, `--ink-soft #3a4554`, `--muted #5f6b7a`, `--line #dde2e8`, `--line-strong #c3cbd5`
- Accent: `--accent #1f5d4a` (deep green), `--accent-soft #dcebe6`; `--good #2f7d5b`, `--bad #b3412e`
- Paid row (dark, like the original sheet): `--paid #2b323c`, `--paid-line #3c4550`, `--paid-text #e6eaef`, `--paid-muted #a9b3bf`; checkbox fill `--check #5fb08f` with the tick in `--paid`

The paid checkbox is the key element: a large square that fills and draws its tick, while the row
turns dark. Respect `prefers-reduced-motion`.

## Working rules

- Opus plans, Sonnet executes: when dispatching execution agents, pass `model: "sonnet"`.
- Comment style in this repo: short JSDoc / one-line comments stating the rule, plain language.
- PRs are squash-merged, so the PR title becomes the commit on `main`: write it as a
  [Conventional Commit](https://www.conventionalcommits.org/) (`feat:`, `fix:`, `chore:`, `ci:`,
  `docs:`, `refactor:`, `test:`; `!` for breaking). Commits inside a PR need not follow it.
- Stacked PRs: after the lower PR is squash-merged, rebase the next one onto `main`
  (`git rebase --onto main <lower-branch> <branch>`) and force-push, or its diff still shows the
  lower PR's commits.
