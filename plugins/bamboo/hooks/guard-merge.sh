#!/usr/bin/env bash
# PreToolUse hook (mcp__github__merge_pull_request): allow an agent's merge only when
# the PR is open and not a draft, every check run and commit status on its head commit
# has finished without failing (one skipped while the PR was a draft must have run since),
# the merge is pinned to that head commit (expectedHeadSha), no review thread is
# unresolved, and, when the PR changes any file other than *.md, bamboo:review-build has
# labelled it `code-reviewed`. Blocks (exit 2, reasons on stderr) when any condition fails or
# can't be checked. When all hold and the PR changes a file in a folder named
# `decisions`, asks the human, naming the files. See
# docs/decisions/2026-12-23-agents-merge-prs-and-ask-when-a-decision-changed.md
# in the bamboo plugin's repo. Cases are in tests/test_guard_merge.py.
set -u

input=$(cat)
HOOK_INPUT="$input" python3 - <<'PY'
import base64, calendar, json, os, re, subprocess, sys, time

REVIEWED_LABEL = "code-reviewed"
OK_CONCLUSIONS = {"success", "neutral", "skipped"}

def block(reasons):
    print("Merge blocked: " + " ".join(reasons) + " Fix these and merge again "
          "(see the bamboo:pr skill).", file=sys.stderr)
    sys.exit(2)

try:
    inp = json.loads(os.environ["HOOK_INPUT"]).get("tool_input", {})
    owner, repo, number = inp["owner"], inp["repo"], int(inp["pullNumber"])
except Exception as e:
    block([f"could not read the merge request ({e})."])

base = f"repos/{owner}/{repo}"

def api(path, paginate=False, jq=None):
    args = ["gh", "api", "-X", "GET", path]
    if paginate:
        args.append("--paginate")
    if jq:
        args += ["--jq", jq]
    try:
        out = subprocess.run(args, capture_output=True, text=True, timeout=30)
    except Exception as e:
        block([f"could not reach GitHub ({e})."])
    if out.returncode != 0:
        block([f"could not read {path} from GitHub: {out.stderr.strip()[:200]}"])
    if jq:
        return [json.loads(line) for line in out.stdout.splitlines() if line.strip()]
    return json.loads(out.stdout)

reasons = []

pr = api(f"{base}/pulls/{number}")
state = pr.get("state")
if state != "open":
    reasons.append(f"PR #{number} is {state}, not open.")
if pr.get("draft"):
    reasons.append(f"PR #{number} is a draft.")
sha = pr["head"]["sha"]
expected = inp.get("expectedHeadSha")
if not expected:
    reasons.append(f"pass expectedHeadSha (the head commit you checked, {sha[:7]}) "
                   "so a later push cannot merge unchecked.")
elif expected != sha:
    reasons.append(f"expectedHeadSha {expected[:7]} is not the PR's head {sha[:7]}: "
                   "a newer commit arrived, so check it first.")

threads = api(f"{base}/pulls/{number}/ccr/review_threads")
open_threads = [t for t in threads if not t.get("resolved")]
if open_threads:
    where = ", ".join("%s:%s" % (t.get("path"), t.get("line") or "outdated")
                      for t in open_threads[:5])
    reasons.append(f"{len(open_threads)} review thread(s) unresolved ({where}).")

runs = api(f"{base}/commits/{sha}/check-runs?per_page=100", paginate=True,
           jq=".check_runs[] | {name, status, conclusion, suite: .check_suite.id}")
workflow_runs = api(f"{base}/actions/runs?head_sha={sha}&event=pull_request&per_page=100", paginate=True,
                    jq=".workflow_runs[] | {id, workflow: .workflow_id, name, path, suite: .check_suite_id, "
                       "created: .created_at, status, conclusion, prs: [.pull_requests[].number]}")

def ran(r):
    return r.get("conclusion") != "skipped"

def did_fail(r):
    return r.get("status") == "completed" and r.get("conclusion") not in OK_CONCLUSIONS

# Marking a PR ready runs its workflows again on the same commit, and can cancel the run before.
# A cancelled run gives way to a newer one that ran. Any other failure on the commit counts.
replaced = [w for w in workflow_runs if w["conclusion"] == "cancelled" and any(
    n["workflow"] == w["workflow"] and n["id"] > w["id"] and ran(n) for n in workflow_runs)]
replaced_suites = {w["suite"] for w in replaced}
runs = [r for r in runs if r.get("suite") not in replaced_suites]
counted = [w for w in workflow_runs if w["suite"] not in replaced_suites]

# A project may skip its checks while a PR is a draft, and GitHub reports a skipped run as
# finished. So a workflow with a draft condition must have run since the PR was marked ready.
SETTLE = 120  # seconds for GitHub to list the runs that marking a PR ready starts

def seconds(at):
    return calendar.timegm(time.strptime(at, "%Y-%m-%dT%H:%M:%SZ"))

def workflow_code(path):
    # The workflow file on the head commit, without its comments.
    text = api("%s/contents/%s?ref=%s" % (base, path, sha), jq=".content | tojson")
    body = base64.b64decode(text[0]).decode("utf-8", "replace") if text else ""
    return "\n".join(line.split("#", 1)[0] for line in body.splitlines())

did_run = {w["workflow"] for w in counted if ran(w)}
newest_skip = {w["workflow"]: w for w in sorted(counted, key=lambda w: w["id"]) if not ran(w)}
unrun = [w for id, w in newest_skip.items() if id not in did_run]
if unrun:
    ready = api(f"{base}/issues/{number}/timeline?per_page=100", paginate=True,
                jq='.[] | select(.event == "ready_for_review") | .created_at | tojson')
    stale = []
    for w in unrun if ready else []:
        code = workflow_code(w["path"].split("@")[0])
        if re.search(r"\bdraft\b", code) and (
                seconds(w["created"]) <= seconds(max(ready))
                or time.time() < seconds(max(ready)) + SETTLE
                or not re.search(r"\bready_for_review\b", code)):
            stale.append(w["name"])
    if stale:
        reasons.append("skipped while the PR was a draft, and not run since it was marked ready: "
                       + ", ".join(stale) + ". Give them two minutes to start; if they don't, their "
                       "workflow must list ready_for_review in its pull_request types.")

# GitHub doesn't say which PR a run was for, only which open PRs share its commit.
others = {n for w in workflow_runs for n in w["prs"]} - {number}
if others and (replaced or set(newest_skip) & did_run):
    reasons.append("another open PR has the same head commit (" + ", ".join(f"#{n}" for n in sorted(others))
                   + "), so its checks can't be told from this PR's: close one, or ask the human to merge.")

pending = [r["name"] for r in runs if r.get("status") != "completed"]
if not pending:
    # A run that has just started may have no checks yet.
    pending = [w["name"] for w in counted if w.get("status") != "completed"]
failed = [r["name"] for r in runs if did_fail(r)]
# A run can end without making a check: cancelled before it began, or unable to start.
named = {r.get("suite") for r in runs if did_fail(r)}
failed += [w["name"] for w in counted if did_fail(w) and w["suite"] not in named]
if pending:
    reasons.append("checks still running: " + ", ".join(pending) + ".")
if failed:
    reasons.append("checks failed: " + ", ".join(failed) + ".")

status = api(f"{base}/commits/{sha}/status")
if status.get("total_count", 0) and status.get("state") != "success":
    combined = status.get("state")
    reasons.append(f"commit status is {combined}.")

def pr_workflows():
    # Names of the head commit's workflows that run on pull requests. Only a 404
    # (no workflows folder) means none; any other error blocks.
    try:
        out = subprocess.run(
            ["gh", "api", "-X", "GET", f"{base}/contents/.github/workflows?ref={sha}"],
            capture_output=True, text=True, timeout=30)
    except Exception as e:
        block([f"could not list workflows ({e})."])
    if out.returncode != 0:
        if "HTTP 404" in out.stderr:
            return []
        block([f"could not list workflows: {out.stderr.strip()[:200]}"])
    names = []
    for f in json.loads(out.stdout):
        if f.get("type") == "file" and f["name"].endswith((".yml", ".yaml")):
            # pull_request_target runs on the base, so it does not count.
            if re.search(r"\bpull_request\b", workflow_code(f["path"])):
                names.append(f["name"])
    return names

if not runs and not pending and not status.get("total_count", 0):
    # Checks may not have started yet: wait for them if a workflow runs on PRs.
    waiting = pr_workflows()
    if waiting:
        reasons.append("no checks have reported on the head commit yet (expected from "
                       + ", ".join(waiting) + ").")

entries = api(f"{base}/pulls/{number}/files?per_page=100", paginate=True, jq=".[] | [.filename, .previous_filename] | tojson")
if len(entries) < pr["changed_files"]:
    # GitHub lists 3000 files at most
    reasons.append(f"GitHub listed only {len(entries)} of {pr['changed_files']} changed files, so the "
                   "rest can't be checked: split the PR, or ask the human to merge it.")
files = [name for entry in entries for name in entry if name]
changes_code = any(not f.endswith(".md") for f in files)
labels = {l["name"] for l in pr.get("labels", [])}
if changes_code and REVIEWED_LABEL not in labels:
    reasons.append(f"The PR changes code but has no `{REVIEWED_LABEL}` label: run "
                   "bamboo:review-build and resolve its findings first.")

if reasons:
    block(reasons)

decisions = [f for f in files if "decisions" in f.split("/")[:-1]]
if decisions:
    print(json.dumps({"hookSpecificOutput": {
        "hookEventName": "PreToolUse",
        "permissionDecision": "ask",
        "permissionDecisionReason": f"PR #{number} changes decision records: " + ", ".join(decisions)
            + ". Allow the merge only if you approved these changes.",
    }}))
PY
code=$?
# Anything but a clean pass (0) or a deliberate block (2) is a crash: block, don't allow.
if [ "$code" -ne 0 ] && [ "$code" -ne 2 ]; then
  echo "Merge blocked: the bamboo merge guard failed (exit $code), so the merge conditions could not be checked." >&2
  exit 2
fi
exit "$code"
