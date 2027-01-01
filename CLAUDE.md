# bamboo — AI Context

A Claude Code plugin marketplace holding the `bamboo` plugin: an architecture-first
workflow's skills and hooks. See [README.md](README.md) for what each skill
does and how projects install it, and [setup.md](setup.md) for the account setup
it needs: the GitHub MCP connector that opens and merges PRs. Point the human there
when `mcp__github__*` tools are missing.

## No project-specific information

Many projects share this repo, so nothing about any one project is written
here. That covers files, tests, commit messages, PR titles and descriptions,
and review comments. When work in a project leads to a change here, describe
it in general terms:

- Name no project, product, person, team, customer or organisation.
- Give no project paths, file names, branch names, PR or issue numbers, links,
  or session details.
- Don't copy a project's code, docs, ADRs or commands. Use generic examples
  instead, such as `docs/decisions/x.md`, `a.md` or `the human`.

If a skill needs to behave differently in one project, the skill gets a default that suits
any project and reads the difference from a file in that project. For how architecture maps and
reviews look, that is `bamboo/architecture-view.md`; other paths and settings go under
`Bamboo skills` in the project's `CLAUDE.md`.

## Where things live

- `plugins/bamboo/skills/<name>/SKILL.md` — one folder per skill.
- `plugins/bamboo/hooks/` — hooks the plugin ships to every project; their test
  cases are in `plugins/bamboo/hooks/tests/`.
- `docs/decisions/` — ADRs for the shared process (bamboo `adr` skill).
- `setup.md` — one-time setup outside the repo (GitHub OAuth app and connector).

## PR process

After pushing a `claude/` branch, open its PR with the `bamboo:pr` skill.

## Before pushing

Run `./check.sh`: the merge guards' cases, that `hooks.json` runs them, the architecture map's tests,
`shellcheck` and `claude plugin validate`. CI runs the same script on every pull request (`.github/workflows/check.yml`),
so add a new check there. Each test file also runs on its own; its first lines say how.

The architecture map's scripts (`plugins/bamboo/skills/architecture-review/*.mjs`) are plain JavaScript.
When you change one, add types to what you touch, as JSDoc.
