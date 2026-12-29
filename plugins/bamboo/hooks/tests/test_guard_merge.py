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
    # Each workflow run on the head commit reports one check, in a check suite of its own
    for r in pr["runs"]:
        if r["conclusion"] != "no checks yet":
            print(json.dumps({"name": r["workflow"], "status": "completed" if r["conclusion"] else "queued",
                              "conclusion": r["conclusion"], "suite": r["id"]}))
elif "/actions/runs" in path:
    for r in pr["runs"]:
        done = r["conclusion"] not in (None, "no checks yet")
        print(json.dumps({"id": r["id"], "workflow": r["workflow"], "name": r["workflow"], "suite": r["id"],
                          "created": r["created"], "status": "completed" if done else "queued",
                          "conclusion": r["conclusion"] if done else None}))
elif "/timeline" in path:
    for at in pr["ready"]:
        print(json.dumps(at))
elif path.endswith("/status"):
    print(json.dumps({"total_count": 0, "state": "pending"}))
else:
    print(json.dumps({"state": "open", "draft": False, "head": {"sha": "a" * 40},
                      "changed_files": pr["total"], "labels": [{"name": n} for n in pr["labels"]]}))
'''


def wf(conclusion, minute, workflow="lint"):
    """A workflow run on the head commit, created `minute` minutes past ten."""
    return {"workflow": workflow, "conclusion": conclusion, "created": at(minute)}


def at(minute):
    return f"2026-01-01T10:{minute:02}:00Z"


def run(files, labels=(), check="success", threads=(), total=None, runs=None, ready=()):
    runs = [wf(check, 0)] if runs is None else runs
    pr = {"files": files, "total": len(files) if total is None else total, "labels": list(labels), "threads": list(threads),
          "runs": [{**r, "id": i} for i, r in enumerate(runs, 1)], "ready": [at(m) for m in ready]}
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
    # A project may skip its checks while the PR is a draft. GitHub reports a skipped check as
    # finished, so it must not stand in for the run that starts when the PR is marked ready
    ("skipped as a draft, not run since", dict(files=["a.md"], runs=[wf("skipped", 0)], ready=[5]),
     "block", ["lint", "marked ready"]),
    ("skipped as a draft in the second it was marked ready", dict(files=["a.md"], runs=[wf("skipped", 5)], ready=[5]),
     "block", ["marked ready"]),
    ("skipped as a draft, one of two run since",
     dict(files=["a.md"], runs=[wf("skipped", 0), wf("skipped", 0, "test"), wf("success", 5)], ready=[5]),
     "block", ["test", "marked ready"]),
    ("skipped as a draft, running now", dict(files=["a.md"], runs=[wf("skipped", 0), wf(None, 5)], ready=[5]),
     "block", ["still running"]),
    ("skipped as a draft, started with no checks yet",
     dict(files=["a.md"], runs=[wf("skipped", 0), wf("no checks yet", 5)], ready=[5]), "block", ["still running"]),
    ("skipped as a draft, failed since", dict(files=["a.md"], runs=[wf("skipped", 0), wf("failure", 5)], ready=[5]),
     "block", ["checks failed"]),
    ("skipped as a draft, passed since", dict(files=["a.md"], runs=[wf("skipped", 0), wf("success", 5)], ready=[5]),
     "pass", []),
    ("marked ready twice, not run since the second",
     dict(files=["a.md"], runs=[wf("skipped", 0)], ready=[0, 5]), "block", ["marked ready"]),
    ("run while a draft", dict(files=["a.md"], runs=[wf("success", 0)], ready=[5]), "pass", []),
    # Only a workflow's newest run on the commit counts: marking the PR ready can cancel the draft's
    ("cancelled by a newer run that passed", dict(files=["a.md"], runs=[wf("cancelled", 0), wf("success", 5)], ready=[5]),
     "pass", []),
    ("passed, then failed", dict(files=["a.md"], runs=[wf("success", 0), wf("failure", 5)]), "block", ["checks failed"]),
    ("another workflow's failure", dict(files=["a.md"], runs=[wf("failure", 0, "test"), wf("success", 5)]),
     "block", ["checks failed: test"]),
    # A check that skips itself for its own reasons still counts as passed
    ("skipped, never a draft", dict(files=["a.md"], check="skipped"), "pass", []),
    ("skipped after it was marked ready", dict(files=["a.md"], runs=[wf("skipped", 6)], ready=[5]), "pass", []),
]

fail = 0
for what, args, want, texts in CASES:
    got, reason = run(**args)
    if got != want or any(t not in reason for t in texts):
        fail += 1
        print(f"FAIL {what}: wanted {want} {texts}, got {got}: {reason[:200]!r}")
print(f"== {len(CASES) - fail} passed, {fail} failed")
sys.exit(1 if fail else 0)
