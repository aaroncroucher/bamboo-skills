#!/usr/bin/env bash
# PreToolUse hook (Bash): block merging a PR from the shell, so every agent merge
# goes through mcp__github__merge_pull_request and its guard-merge.sh checks. The
# check is shell_guard.py's `merge` mode (cases in tests/test_shell_guard.py),
# which reads the hook's JSON on stdin. Exit 2 blocks and shows stderr to the
# agent; a crash blocks too.
set -u

python3 "$(dirname "$0")/shell_guard.py" merge
code=$?
if [ "$code" -ne 0 ] && [ "$code" -ne 2 ]; then
  echo "Blocked: the bamboo shell merge guard failed (exit $code)." >&2
  exit 2
fi
exit "$code"
