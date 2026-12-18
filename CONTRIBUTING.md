# Contributing to Paysheet

Thanks for wanting to help. Bug reports, ideas and pull requests are all welcome. Paysheet is MIT
licensed, so you are also free to fork it and run or reshape your own copy without contributing back.

## How to contribute

1. **Fork** this repository and clone your fork.
2. **Branch** off `main`: `git switch -c feat/short-description`.
3. Make your change, run the checks below, and push to your fork.
4. **Open a pull request** against `main` of this repository.

Pull requests are squash-merged, so the PR title becomes the commit on `main`. Write it as a
[Conventional Commit](https://www.conventionalcommits.org/): `feat:`, `fix:`, `docs:`, `refactor:`,
`test:`, `chore:`, `ci:` (add `!` for a breaking change). Commits inside the PR can be anything.

### Keep PRs focused

One PR, one change. A reviewer should be able to read the whole diff in one sitting and understand
why every line is there. Avoid mixing a feature with unrelated renames, formatting or refactors; send
those as their own PR. If you are unsure whether something is wanted, open an issue first.

## Local setup

You need Node (version in [`.nvmrc`](.nvmrc)) and [pnpm](https://pnpm.io/).

```sh
pnpm install     # also installs the pre-push hook (lint, test, build)
pnpm dev         # Vite dev server
```

### Run PocketBase locally

The app needs a [PocketBase](https://pocketbase.io/) server to sign in and store data. Run your own
on your machine; never point screenshots or tests at someone else's server.

The easiest way is [Docker](https://docs.docker.com/get-docker/) with the repo's own
[`Dockerfile`](Dockerfile), which is the same PocketBase image and migrations that production uses:

1. Build and start it from the repo root. The migrations in `pb_migrations/` create every
   collection at boot:

   ```sh
   docker build -t paysheet-pb .
   docker run -d --name paysheet-pb -p 8090:8080 -v paysheet-pb-data:/app/pb_data paysheet-pb
   ```

   It listens on `http://127.0.0.1:8090`; data lives in the `paysheet-pb-data` volume.
2. Create an admin account:

   ```sh
   docker exec paysheet-pb /app/pocketbase superuser create you@example.com your-password
   ```

3. Open the dashboard at `http://127.0.0.1:8090/_/`, sign in, open the **users** collection and add
   one record (email + password). This is the account you sign in to the app with; public sign-up
   is off.
4. Point the app at your server and start it:

   ```sh
   VITE_POCKETBASE_URL=http://127.0.0.1:8090 pnpm dev
   ```

   or put `VITE_POCKETBASE_URL=http://127.0.0.1:8090` in a `.env` file (gitignored).

Stop it with `docker stop paysheet-pb` and bring it back with `docker start paysheet-pb`. To start
from an empty database: `docker rm -f paysheet-pb && docker volume rm paysheet-pb-data`.

See [docs/schema.md](docs/schema.md) for how the collections and month rules work.

## Before you open a PR

Run the same checks as CI (the pre-push hook runs them too):

```sh
pnpm lint
pnpm test
pnpm build
```

- **Schema changes** need a new file in `pb_migrations/` *and* the matching edit in
  `src/lib/db/schema.ts`; `pnpm test` fails if they drift apart.
- **Screenshots are required** for new features and any visible UI change. Take them from your
  local app and PocketBase, and add before/after shots to the PR description. A short screen
  recording is welcome for interactions.
- **Use fake data only.** The repo and the live page are public: no real amounts, names, `.env`
  files, tokens or other personal data in code, commits or screenshots.

## AI / agent-generated code

Code written with AI assistants or coding agents is welcome. Agents must follow both
[`CLAUDE.md`](CLAUDE.md) and this file: Claude Code loads them automatically (`CLAUDE.md` imports
this file); Cursor and other agents are pointed to them by [`AGENTS.md`](AGENTS.md). You are still
the author of what they write:

- Read and understand every line before you open the PR, and be ready to explain it in review.
- Mention in the PR description that an agent helped, and which parts.
- Run the checks and take the screenshots yourself; don't rely on the agent saying it works.

### Big changes: stacked PRs

Agents make it easy to produce a large diff. Large features and refactors must be split into
**stacked PRs**: a chain of small PRs, each reviewable on its own, each building on the one before.

1. Open PR 1 from `feat/x-part-1` against `main`.
2. Branch `feat/x-part-2` off `feat/x-part-1`. Open PR 2 against `main` too, and say in its
   description "Stacked on #<PR 1>; review only the last N commits" (or, if you have push access to
   this repo, set its base to `feat/x-part-1`).
3. Number them in the titles, e.g. `refactor: split repository (1/3)`.
4. After PR 1 is squash-merged, rebase the next one so its diff only shows its own commits, then
   force-push:

   ```sh
   git fetch upstream
   git rebase --onto upstream/main feat/x-part-1 feat/x-part-2
   git push --force-with-lease
   ```

   (`upstream` is this repository: `git remote add upstream https://github.com/earljohn004/paysheet.git`.)

## Code style

[`CLAUDE.md`](CLAUDE.md) describes the project layout, import rules, state and storage design, and
the design tokens. In short: kebab-case files, `@/` imports across folders, logic in hooks and
`lib/`, components only render, colours from the tokens in `src/index.css`, and short comments that
state the rule rather than the history. `pnpm lint` enforces the import boundaries.

## License

By contributing, you agree that your contributions are licensed under the [MIT License](LICENSE.txt).
