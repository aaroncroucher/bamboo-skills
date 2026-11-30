#!/usr/bin/env bash
# PreToolUse hook (Bash): ask the human before any shell command that mentions a
# decisions folder and may change it. The `ask` rules in settings.json only cover
# the Edit/Write tools; this covers the shell route. The check is the plugin's
# shell_guard.py `decisions` mode (cases in plugins/bamboo/hooks/tests/). If it
# can't run, it asks. ADRs are changed only through the bamboo:adr skill.
set -u

python3 "$(dirname "$0")/../../plugins/bamboo/hooks/shell_guard.py" decisions || cat <<'JSON'
{"hookSpecificOutput": {"hookEventName": "PreToolUse", "permissionDecision": "ask", "permissionDecisionReason": "The decisions guard could not check this command, so it asks."}}
JSON
exit 0
