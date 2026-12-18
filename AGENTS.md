# AGENTS.md

Instructions for coding agents (Cursor, Codex, Copilot, Gemini and others) working in this repository.

Before making any change, read and follow both of these files. They are the project's rules, not
suggestions:

- [`CLAUDE.md`](CLAUDE.md): architecture, commands, project structure, import rules, design tokens
  and code style. It is written for Claude Code but applies to every agent; skip only the lines about
  Claude models.
- [`CONTRIBUTING.md`](CONTRIBUTING.md): fork and PR workflow, focused PRs, local PocketBase setup,
  required checks, screenshots, and splitting large changes into stacked PRs.

Never commit `.env`, real amounts or personal data: the repo and the live page are public.
