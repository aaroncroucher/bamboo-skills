"""Cases for shell_guard.py. Run: python3 plugins/bamboo/hooks/tests/test_shell_guard.py

The cases come from code reviews of the guard. Merge-command text is built from
pieces so this file's own shell commands never look like a merge.
"""
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
from shell_guard import is_merge

M = "mer" + "ge"
P = "gh pr " + M
MERGE_BLOCK = [
    f"{P} 5", f"{P} 5 --squash", f"gh pr -R a/b {M} 5", f"gh -R a/b pr {M} 5",
    f"gh --repo a/b pr {M} 5", f"cd x && {P} 5", f"/usr/bin/{P} 5",
    f"gh api -X PUT repos/a/b/pulls/5/{M}", "gh api -X PUT repos/a/b/pulls/5/ccr/auto_" + M,
    f"curl -X PUT https://api.github.com/repos/a/b/pulls/5/{M}",
    f"curl -X PUT \\\n  https://api.github.com/repos/o/r/pulls/5/{M}",
    f"gh api \\\n -X PUT repos/o/r/pulls/5/{M}", f"gh pr \\\n {M} 5",
    "gh api graphql -f query='mutation {\n " + M + "PullRequest(input:{}) { x } }'",
    f"echo $({P} 5)", f"({P} 5)", f'bash -c "{P} 5"', f"sh -c '{P} 5'", f"echo `{P} 5`",
    f"GH_TOKEN=x gh api -X PUT repos/o/r/pulls/5/{M}",
    f"sudo curl -X PUT https://api.github.com/repos/o/r/pulls/5/{M}",
    f"(gh api -X PUT repos/o/r/pulls/5/{M})", f"true & gh api -X PUT repos/o/r/pulls/5/{M}",
    f"eval '{P} 5'", f"echo 5 | xargs {P}", f"ls\n{P} 5", f"sudo -u bob {P} 5", f"timeout 5 {P} 5",
    f"echo hi # note\n{P} 5", f'echo "$({P} 5)"', f"bash <<EOF\n{P} 5\nEOF",
    f"doas {P} 5", f"time -p {P} 5", f"sudo --user root {P} 5", f'git commit -m "use <<END"\n{P} 5',
    f"echo it's; {P} 5",
    f"cat <<EOF\n$({P} 5)\nEOF", f"cat <<EOF | bash\n{P} 5\nEOF", f"cat <<EOF | sh -s\n{P} 5\nEOF",
    f"echo $((1<<X))\n{P} 5",
    f"echo a\\ #; {P} 5",
]
MERGE_ALLOW = [
    f"git {M} origin/main", "ls", "gh api repos/a/b/pulls/5/files", f"gh api repos/a/b/pulls/5/{M}-base",
    'gh pr create --title "Widen the merge guard" --body "pr merge text"',
    f'gh pr edit 25 --body "we will {M} after {P} review"', "gh pr view 5",
    f"gh pr create --title {M}", f"gh pr list --search {M}",
    f'git commit -m "notes; {P} is now blocked"',
    f'git commit -m "line one\n{P} is documented here\nline three"',
    f"gh pr create --title t --body \"$(cat <<'EOF'\nSummary\n{P} 5 is what we stopped\nEOF\n)\"",
    f"cat > notes.md <<EOF\n{P} 5\nEOF", f"grep -rn '{P}' .",
    f"echo 'curl -X PUT https://api.github.com/repos/o/r/pulls/5/{M}'", "echo " + "x" * 200000,
    'gh pr create --body "$(echo "it\'s")"', f"cat <<'EOF'\n$({P} 5) is literal here\nEOF",
    f"git commit -F - <<EOF\nmessage\n  EOF\n{P} 5 is mentioned here\nEOF",
    # The pipe-into-shell check was dropped, so these are not blocked
    f"git log --grep '{P}' && bash scripts/test.sh", f"echo 'do not {P}'; sh build.sh",
]

fail = 0
for cases, check, want, label in [
    (MERGE_BLOCK, is_merge, True, "merge should block"), (MERGE_ALLOW, is_merge, False, "merge should allow"),
]:
    for c in cases:
        if check(c) != want:
            fail += 1
            print(f"FAIL {label}: {c[:80]!r}")
total = len(MERGE_BLOCK) + len(MERGE_ALLOW)
print(f"== {total - fail} passed, {fail} failed")
sys.exit(1 if fail else 0)
