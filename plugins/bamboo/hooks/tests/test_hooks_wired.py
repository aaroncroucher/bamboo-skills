"""The guards are switched on. Run: python3 plugins/bamboo/hooks/tests/test_hooks_wired.py

The other tests show that each guard works. These show that hooks.json runs it: they find the hooks for a tool
as Claude Code does, and run each command as it is written there, which also needs the script to be executable.
"""
import json, os, re, subprocess, sys

PLUGIN = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".."))
MERGE_COMMAND = "gh pr " + "mer" + "ge 5"  # in pieces, so this file's own commands never look like a merge


def run_hooks(tool, tool_input):
    """The exit codes of the PreToolUse hooks that run for `tool`. 2 blocks the call; any other lets it through."""
    with open(os.path.join(PLUGIN, "hooks", "hooks.json")) as f:
        entries = json.load(f)["hooks"].get("PreToolUse", [])
    return [
        subprocess.run(hook["command"], shell=True, capture_output=True, text=True,
                       input=json.dumps({"tool_name": tool, "tool_input": tool_input}),
                       env={**os.environ, "CLAUDE_PLUGIN_ROOT": PLUGIN}).returncode
        for entry in entries if re.fullmatch(entry["matcher"], tool)
        for hook in entry["hooks"]
    ]


CASES = [
    # A merge request that names no PR can't be checked, so the guard blocks it without asking GitHub.
    ("the merge tool is guarded", "mcp__github__merge_pull_request", {}, True),
    ("merging from the shell is guarded", "Bash", {"command": MERGE_COMMAND}, True),
    ("another shell command runs", "Bash", {"command": "ls"}, False),
]

failed = 0
for name, tool, tool_input, blocks in CASES:
    try:
        codes = run_hooks(tool, tool_input)
        ok = 2 in codes if blocks else codes != [] and set(codes) == {0}
    except (OSError, ValueError, KeyError) as e:
        codes, ok = repr(e), False
    if not ok:
        failed += 1
        print(f"FAIL {name}: exit codes {codes}")
print(f"== {len(CASES) - failed} passed, {failed} failed")
sys.exit(1 if failed else 0)
