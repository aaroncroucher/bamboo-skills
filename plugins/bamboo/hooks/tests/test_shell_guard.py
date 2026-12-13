"""Cases for shell_guard.py. Run: python3 plugins/bamboo/hooks/tests/test_shell_guard.py

The cases come from code reviews of the guards. Merge-command text is built from
pieces so this file's own shell commands never look like a merge.
"""
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
from shell_guard import decisions_ask, is_merge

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
DECISIONS_ASK = [
    "cd code && rm decisions/x.md", 'for f in docs/decisions/*; do rm "$f"; done',
    "if true; then rm docs/decisions/x.md; fi", "FOO=1 rm docs/decisions/x.md",
    "env FOO=1 rm docs/decisions/x.md", 'find docs/decisions -name "*.md" | xargs -n 1 rm',
    "command rm docs/decisions/x.md", "nohup rm docs/decisions/x.md", "timeout 5 rm docs/decisions/x.md",
    "/bin/rm docs/decisions/x.md", "\\rm docs/decisions/x.md", "sed -Ei s/a/b/ docs/decisions/x.md",
    "sed --in-place s/a/b/ strategy/decisions/x.md", "git -C docs mv decisions/a decisions/b",
    "{ rm docs/decisions/x.md; }", "! rm docs/decisions/x.md", "echo `rm docs/decisions/x.md`",
    "unlink docs/decisions/x.md", "shred -u docs/decisions/x.md",
    "gh api repos/a/b/contents/docs/decisions/x.md -X DELETE", "git checkout main -- docs/decisions",
    "nice rm docs/decisions/x.md", "cd docs/decisions && rm x.md", "cd docs/decisions; mv a.md b.md",
    "git -c x=y checkout -- docs/decisions", "sudo -u bob rm docs/decisions/x.md",
    "cp a.md docs/decisions/", "python -c \"open('docs/decisions/x','w')\"", "cat x | python3 - docs/decisions",
    "echo x > docs/decisions/a.md", "cat > docs/decisions/a.md <<EOF\nbody\nEOF",
    "npx markdownlint-cli2 --fix code/decisions/a.md", "find decisions -delete",
    "ls docs/decisions | xargs rm", "bash scripts/x.sh docs/decisions/a.md", 'bash -c "rm docs/decisions/a.md"',
    "ls decisions # list\nrm decisions/x.md", "echo it's; rm decisions/x", "true&&(rm decisions/x.md)",
    "(cat a)>decisions/b.md", 'echo "$(rm decisions/x.md)"', "grep x decisions <<< foo\nrm decisions/a.md",
    'git commit -m "use <<END"\nrm decisions/a.md', "sudo --user root rm decisions/x.md",
    "xargs --max-args 1 rm < decisions/list", "time -p rm decisions/x.md", "doas rm decisions/x.md",
    "ionice rm decisions/x.md", "curl -o decisions/x.md https://e.com", "wget -O decisions/x.md https://e.com",
    "tar -xf adrs.tar -C code/decisions", "unzip -o x.zip -d strategy/decisions", "ed decisions/x.md",
    "cat x | sponge decisions/x.md",
    "ls decisions/* | xargs sed -i s/a/b/", "ls decisions/* | xargs awk -i inplace 1",
    "sort -o decisions/x.md decisions/x.md", "uniq a decisions/x.md", "yq -i '.a=1' decisions/x.yml",
    "tree -o decisions/x.md", "rg --pre ./x.sh foo decisions", "sed -n 'w decisions/x.md' a",
    "awk 'BEGIN{system(\"rm decisions/x.md\")}'", "find decisions -fprint0 decisions/x",
    "gh api repos/o/r/contents/docs/decisions/x.md -f message=x -f content=eA==",
    "gh api -XPUT repos/o/r/contents/docs/decisions/x.md", "GIT_EXTERNAL_DIFF='rm -rf decisions' git diff",
    "git -c diff.external='rm -rf decisions' diff", "git diff --output=decisions/x.md",
    "cat <<EOF\n$(rm decisions/x.md)\nEOF", "gh repo clone o/r decisions",
    "gh release download -D decisions",
    "echo a\\ #; rm docs/decisions/x.md", "git config -f docs/decisions/x.md a.b c",
    "git fetch --upload-pack='rm -rf docs/decisions' origin", "git grep -O'sed -i x' foo -- docs/decisions",
    "sort -uo docs/decisions/x.md docs/decisions/x.md", "sort --outp=docs/decisions/x.md a",
    "tree -fo docs/decisions/x.md", "cd docs/decisions && echo x > 0001", "file -C -m docs/decisions/x",
    "less -o docs/decisions/log docs/decisions/x.md",
    # A decisions path reaches a write without the writing command naming it
    'ls decisions | while read f; do sed -i s/a/b/ "$f"; done', "D=docs/decisions; sed -i s/a/b/ $D/x.md",
    "export D=docs/decisions && rm $D/x.md", "pushd docs/decisions && sed -i s/a/b/ x.md",
    "python3 - <<'EOF'\nopen('docs/decisions/x.md', 'w')\nEOF", "cat <<EOF | bash\nrm docs/decisions/x.md\nEOF",
    "ls docs/decisions | xargs -I{} cp a.md {}", "sed -i s/a/b/ $(ls docs/decisions/*.md)",
    'f() { rm "$1"; }; f docs/decisions/x.md', "cat docs/decisions/x.md | tee docs/b.md",
    "D=$(ls docs/decisions | head -1); rm $D", "read D < docs/decisions/list; rm $D",
    "printf -v D %s docs/decisions; rm $D/x.md", "ls docs/decisions > list; xargs rm < list",
    # sed that can write: in place, a script file, or a w, W or e command or flag
    "sed -ni 1p docs/decisions/x.md", "sed -n -f s.sed docs/decisions/x.md", "sed --file=s.sed docs/decisions/x.md",
    "sed -n '1W docs/decisions/x.md' a", "sed 's/a/b/w docs/decisions/x.md' a", "sed 's/a/rm x/e' docs/decisions/x.md",
    "sed '1e rm docs/decisions/x.md' a", "sed -e p -e 'w docs/decisions/x.md' a",
    "sed --expression='w docs/decisions/x.md' a", "sed -n '/a/,/b/w docs/decisions/x.md' a",
    "sed -n 1p docs/decisions/a.md > docs/decisions/b.md", "sed -n 1p a 2> docs/decisions/b.md",
    "sed 'r docs/decisions/a.md' docs/decisions/b.md", "sed 1 docs/decisions/x.md",
    # GNU sed ends a label at whitespace or }, then runs what follows
    "sed -n 'b l w docs/decisions/x.md' a", "sed -n ':l w docs/decisions/x.md' a",
    "sed -n ':l\tw docs/decisions/x.md' a", "sed -n '/a/{t l}w docs/decisions/x.md' a",
    # A script or argument from a variable or $'...': the guard can't see its text
    "x='1w docs/decisions/y.md'; sed -n \"$x\" docs/decisions/a.md",
    "for x in '1w docs/decisions/y.md'; do sed -n \"$x\" docs/decisions/a.md; done",
    "sed -n $'p\\x3bw docs/decisions/a.md xp' docs/decisions/b.md", "sed -n $'1\\x77 x' docs/decisions/b.md",
    "sed -n '$p' docs/decisions/x.md", "find docs/decisions $'-delete'", "x=-delete; find docs/decisions $x",
    'for x in -i; do sed -n p "$x" docs/decisions/a.md; done', 'for f in *.md; do sed -n p $f docs/decisions/a.md; done',
    'for f in $(ls docs/decisions); do sed -n p $f; done', 'for f in a.md; do f=-i; sed -n p $f docs/decisions/a.md; done',
    'sed -n p $f docs/decisions/a.md; for f in a.md; do cat $f; done', 'for f in a; do read f; sed -n p $f docs/decisions/x; done',
    'for f in a.md; do sed -n p ${f/a/-i} docs/decisions/a.md; done',
    # An uppercase loop variable may be exported, as for an assignment
    "for PATH in /tmp/bin; do cat docs/decisions/x.md; done",
    # 1 is uniq's output operand here, not a descriptor
    "uniq docs/decisions/a.md 1 > /dev/null",
    # BSD's -l takes no number, so the word after it is the script; BSD's -I edits in place
    "sed -l 'w docs/decisions/x.md' p", "sed -I '' s/a/b/ docs/decisions/x.md",
    # GNU accepts unambiguous abbreviations of long options
    "sed --in s/a/b/ docs/decisions/x.md", "sed -n --expr='w docs/decisions/x.md' a",
    "sed -n 's/a/b/ w docs/decisions/x.md' a",
    # A loop or assignment that reaches a write
    'for f in docs/decisions/*.md; do sed -i s/a/b/ "$f"; done 2>/dev/null',
    'for f in docs/decisions/*.md; do s=$(rm "$f"); done', "x=$(rm docs/decisions/x.md)",
    'PATH=/tmp/bin:$PATH; for f in docs/decisions/*.md; do cat "$f"; done',
    'for f in docs/decisions/*.md; do GIT_EXTERNAL_DIFF=x; git diff "$f"; done',
    'for f in docs/decisions/*.md; do FOO=1 rm "$f"; done',
]
DECISIONS_ALLOW = [
    "cat docs/decisions/x.md", "grep -rn decisions README.md 2>/dev/null", "ls docs/decisions 2>&1",
    "cat .claude/hooks/guard-decisions-bash.sh", 'find docs/decisions -name "*.md"',
    "ls docs/decisions | xargs wc -l", "grep -rn decisions *.sh", "git status", "git log -- docs/decisions",
    "cd docs/decisions; git commit -am x", 'gh pr create --title t --body "the decisions -> skill"',
    "rm docs/decisions_old/x.md", "gh api repos/a/b/contents/docs/decisions/x.md",
    'git add docs/decisions/a.md && git commit -m "ADR: x" && git push',
    "ls decisions # this would rm decisions/x.md", "cat docs/decisions/a.md | head -5 | wc -l",
    "git -C docs log -- decisions", "ls decisions | sort", "grep -c x decisions/*.md | sort -n",
    "gh pr view 5 --json files | jq . # decisions", "gh api repos/o/r/contents/docs/decisions",
    "gh api -X GET repos/o/r/contents/docs/decisions",
    "ls docs/decisions/$(date +%Y)", "cat $(ls docs/decisions)", "ls docs/decisions >&2", "ls docs/decisions 2>&-",
    "git fetch origin && git log -- docs/decisions",
    # Only reads name a decisions folder; the writes go elsewhere, so they can't touch it
    "sed -i s/a/b/ test/x.ts\ncat > src/0012.sql <<'EOF'\n-- the envelope ADR\nEOF\ngrep -rln envelope ../decisions/ | head",
    "head -1 docs/decisions/a.md; git config user.name; git add -A src && git commit -q -m x",
    "cat docs/decisions/a.md; python3 - <<'EOF'\nprint(open('/tmp/t.jsonl').read()[:10])\nEOF",
    "T=$'\\n\\nfooter' && git add docs/decisions && git commit -q -m \"ADR: x$T\"",
    "grep -l envelope docs/decisions/*.md; npm test", "ls docs/decisions && npx prettier --write src",
    # Rewrites the whole tree, but asks no more than it would without the ls
    "gh pr checkout 5 && ls decisions",
    'gh pr create --body "$(echo "decisions it\'s")"',
    # sed that only prints, loops that only read, and lowercase assignments
    "sed -n 15,34p docs/decisions/x.md", "sed -n '/^## Decision/,/^## Alternatives/p' docs/decisions/x.md | head -15",
    "sed -n '1,/<\\/style>/p' docs/decisions/x.md", "sed '/<style>/,$ d' docs/decisions/x.md",
    "sed -E 's/^- Status: //p;q' docs/decisions/x.md", "sed -n -e 1p -e '$!d' docs/decisions/x.md",
    'for f in docs/decisions/a.md b.md; do sed -n 1p "$f"; git log -1 -- ${f}; done',
    "sed 's|a|b|g' docs/decisions/x.md", "sed -n '3{p;q}' docs/decisions/x.md",
    "sed -n ': l;p' docs/decisions/x.md", "sed -n '/a/{b l};p;:l' docs/decisions/x.md",
    'for f in docs/decisions/*.md; do s=$(grep -m1 Status "$f"); echo "$f | $s"; done',
    'cd docs/decisions; for f in a.md b.md; do echo "== $f"; sed -n 9,20p $f; done 2>/dev/null',
    "for f in $(ls docs/decisions | grep watermark); do head -5 docs/decisions/$f; done",
    "d=docs/decisions; ls $d",
 'gh pr create --title t --body "$(cat <<\'EOF\'\nedits decisions\nEOF\n)"',
]


fail = 0
for cases, check, want, label in [
    (MERGE_BLOCK, is_merge, True, "merge should block"), (MERGE_ALLOW, is_merge, False, "merge should allow"),
    (DECISIONS_ASK, decisions_ask, True, "decisions should ask"),
    (DECISIONS_ALLOW, decisions_ask, False, "decisions should allow"),
]:
    for c in cases:
        if check(c) != want:
            fail += 1
            print(f"FAIL {label}: {c[:80]!r}")
total = len(MERGE_BLOCK) + len(MERGE_ALLOW) + len(DECISIONS_ASK) + len(DECISIONS_ALLOW)
print(f"== {total - fail} passed, {fail} failed")
sys.exit(1 if fail else 0)
