"""Cases for guard-merge.sh. Run: python3 plugins/bamboo/hooks/tests/test_guard_merge.py

Runs the real hook with a stand-in `gh` on PATH that answers from a canned PR.
"""
import json, os, subprocess, sys, tempfile

HOOK = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "guard-merge.sh")
SHA = "a" * 40
GH = r'''#!/usr/bin/env python3
import json, os, sys
pr = json.loads(os.environ["FAKE_PR"])
path = next(a for a in sys.argv[1:] if a.startswith("repos/"))
if "/files" in path:
    for f in pr["files"]:
        print(json.dumps(f if isinstance(f, list) else [f, None]))  # [name, previous name], as the hook's --jq prints them
elif "/ccr/review_threads" in path:
    print(json.dumps(pr["threads"]))
elif "/check-runs" in path:
    print(json.dumps({"name": "lint", "status": "completed", "conclusion": pr["check"]}))
elif path.endswith("/status"):
    print(json.dumps({"total_count": 0, "state": "pending"}))
else:
    print(json.dumps({"state": "open", "draft": False, "head": {"sha": "a" * 40},
                      "changed_files": pr["total"], "labels": [{"name": n} for n in pr["labels"]]}))
'''


def run(files, labels=(), check="success", threads=(), total=None):
    pr = {"files": files, "total": len(files) if total is None else total, "labels": list(labels), "check": check, "threads": list(threads)}
    call = {"tool_input": {"owner": "o", "repo": "r", "pullNumber": 5, "expectedHeadSha": SHA}}
    with tempfile.TemporaryDirectory() as d:
        gh = os.path.join(d, "gh")
        with open(gh, "w") as f:
            f.write(GH)
        os.chmod(gh, 0o755)
        out = subprocess.run(["bash", HOOK], input=json.dumps(call), capture_output=True, text=True,
                             env={**os.environ, "PATH": d + os.pathsep + os.environ["PATH"],
                                  "FAKE_PR": json.dumps(pr)})
    if out.returncode == 2:
        return "block", out.stderr
    if out.returncode == 0 and not out.stdout.strip():
        return "pass", ""
    if out.returncode == 0:
        decision = json.loads(out.stdout)["hookSpecificOutput"]
        return decision["permissionDecision"], decision["permissionDecisionReason"]
    return f"exit {out.returncode}", out.stderr


CASES = [  # what, arguments, expected outcome, text the reason must hold
    ("docs only", dict(files=["README.md"]), "pass", []),
    ("reviewed code", dict(files=["a.py"], labels=["code-reviewed"]), "pass", []),
    ("a decision", dict(files=["README.md", "docs/decisions/x.md"]), "ask", ["docs/decisions/x.md"]),
    ("a decisions folder at the root", dict(files=["decisions/x.md"]), "ask", ["decisions/x.md"]),
    ("two decisions folders", dict(files=["a/decisions/x.md", "b/decisions/y.md"]), "ask",
     ["a/decisions/x.md", "b/decisions/y.md"]),
    ("a record moved out", dict(files=[["old/x.md", "docs/decisions/x.md"]]), "ask", ["docs/decisions/x.md"]),
    # GitHub lists 3000 files at most, so a longer PR can hide a record. A rename's two
    # names count as one file, or they would hide the shortfall
    ("a list cut short", dict(files=["a.md"], total=2), "block", ["1 of 2"]),
    ("a list cut short, with a rename", dict(files=[["b.md", "a.md"]], total=2), "block", ["1 of 2"]),
    ("a name GitHub must quote", dict(files=['docs/decisions/a "b".md']), "ask", ['a "b".md']),
    ("a lookalike folder", dict(files=["docs/decisions_old/x.md"]), "pass", []),
    ("a lookalike file", dict(files=["docs/decisions.md"]), "pass", []),
    # Blocking comes first: the human is asked once, when nothing else is left to fix
    ("a decision, failed check", dict(files=["docs/decisions/x.md"], check="failure"), "block", ["checks failed"]),
    ("a decision, open thread", dict(files=["docs/decisions/x.md"], threads=[{"path": "a", "line": 1}]),
     "block", ["unresolved"]),
    ("a decision with unreviewed code", dict(files=["docs/decisions/x.md", "a.py"]), "block", ["code-reviewed"]),
    ("a decision with reviewed code", dict(files=["docs/decisions/x.md", "a.py"], labels=["code-reviewed"]),
     "ask", ["docs/decisions/x.md"]),
]

fail = 0
for what, args, want, texts in CASES:
    got, reason = run(**args)
    if got != want or any(t not in reason for t in texts):
        fail += 1
        print(f"FAIL {what}: wanted {want} {texts}, got {got}: {reason[:200]!r}")
print(f"== {len(CASES) - fail} passed, {fail} failed")
sys.exit(1 if fail else 0)
