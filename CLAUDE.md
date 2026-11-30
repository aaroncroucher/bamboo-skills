# bamboo — AI Context

A Claude Code plugin marketplace holding the `bamboo` plugin: an architecture-first
workflow's skills and hooks. See [README.md](README.md) for what each skill
does and how projects install it.

## Where things live

- `plugins/bamboo/skills/<name>/SKILL.md` — one folder per skill.
- `plugins/bamboo/hooks/` — hooks the plugin ships to every project; their test
  cases are in `plugins/bamboo/hooks/tests/`.
- `docs/decisions/` — ADRs for the shared process (bamboo `adr` skill).

## PR process

After pushing a `claude/` branch, open its PR with the `bamboo:pr` skill.

## Before pushing

- `claude plugin validate .` checks the plugin structure.
- `python3 plugins/bamboo/hooks/tests/test_shell_guard.py` runs the shell merge
  and decisions guards' cases; it exits 1 on any failure.
