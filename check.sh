#!/usr/bin/env bash
# Every check on this repository. CI runs it on each pull request; run it before pushing.
# Each check runs even when an earlier one failed, so one run reports them all.
# Needs python3, node, shellcheck and claude (npm install -g @anthropic-ai/claude-code).
set -u
cd "$(dirname "$0")" || exit 1
# Git sets these for the commands it runs, such as a hook's, and the map tests' own commits would then land here.
unset GIT_DIR GIT_WORK_TREE GIT_INDEX_FILE

failed=()
check() {
  local name=$1 output
  shift
  if output=$("$@" 2>&1); then
    echo "✓ $name"
  else
    printf '✗ %s\n%s\n\n' "$name" "$output"
    failed+=("$name")
  fi
}

# Not mapfile: a Mac's own bash is too old for it.
scripts=()
while IFS= read -r script; do scripts+=("$script"); done < <(git ls-files --cached --others --exclude-standard '*.sh')
check 'merge guard' python3 plugins/bamboo/hooks/tests/test_guard_merge.py
check 'shell merge guard' python3 plugins/bamboo/hooks/tests/test_shell_guard.py
check 'guards switched on' python3 plugins/bamboo/hooks/tests/test_hooks_wired.py
check 'architecture map' node --test plugins/bamboo/skills/architecture-review/tests/proposal.test.mjs
check 'shellcheck' shellcheck "${scripts[@]}"
check 'marketplace' claude plugin validate .
check 'plugin and its skills' claude plugin validate plugins/bamboo

[ ${#failed[@]} -eq 0 ] || { printf 'Failed: %s\n' "${failed[@]}" >&2; exit 1; }
