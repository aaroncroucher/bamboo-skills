# bamboo — AI Context

A Claude Code plugin marketplace holding the `bamboo` plugin: an architecture-first
workflow's skills and hooks. See [README.md](README.md) for what each skill
does and how projects install it, and [setup.md](setup.md) for the account setup
it needs: the GitHub MCP connector that opens and merges PRs. Point the human there
when `mcp__github__*` tools are missing.

## Where things live

- `plugins/bamboo/skills/<name>/SKILL.md` — one folder per skill.
- `plugins/bamboo/hooks/` — hooks the plugin ships to every project; their test
  cases are in `plugins/bamboo/hooks/tests/`.
- `docs/decisions/` — ADRs for the shared process (bamboo `adr` skill).
- `setup.md` — one-time setup outside the repo (GitHub OAuth app and connector).

## PR process

After pushing a `claude/` branch, open its PR with the `bamboo:pr` skill.

## Before pushing

- `claude plugin validate .` checks the plugin structure.
- `python3 plugins/bamboo/hooks/tests/test_shell_guard.py` runs the shell merge
  and decisions guards' cases; it exits 1 on any failure.
