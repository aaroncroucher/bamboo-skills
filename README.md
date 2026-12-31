# bamboo

A Claude Code plugin marketplace holding one plugin, `bamboo`: an architecture-first
workflow for Claude Code agents, from planning and architecture approval through to
reviewed, guarded PR merges. Skills appear in sessions as `bamboo:<name>`.

| Skill | Use |
| --- | --- |
| `bamboo:planning` | Start a planning session from a handover doc and ADRs (or build both from scratch), end it with the files to carry forward, or pack the repo's ADRs for one |
| `bamboo:architecture` | Approve the architecture of a coding task before planning, with an interactive map of where each new feature would live and the interfaces it would add or change |
| `bamboo:spec` | Plan an implementation against the approved architecture |
| `bamboo:review-build` | Run one independent code review when a build is finished, before its PR leaves draft |
| `bamboo:architecture-review` | After a build, show how its architecture changed on an interactive before/after map, and record the refactors the human picks |
| `bamboo:pr` | Open the PR after pushing (its own template filled, subscribed), then squash-merge it once checks and review are done |
| `bamboo:adr` | Write or supersede an ADR, with the human approving its text first |
| `bamboo:walkthrough` | Script each phase's key workflows, recorded as videos of the running app for the human to watch; sign-in, target and trigger are swappable modules |
| `bamboo:improve-agent-process` | Choose and scaffold the right steering mechanism |

## Use it in a project

Bamboo opens and merges PRs through the GitHub MCP connector. Set it up once for
your claude.ai account first: see [setup.md](setup.md).

Install it from Claude Code:

```
/plugin marketplace add aaroncroucher/bamboo-skills
/plugin install bamboo@bamboo-skills
```

In Claude Code cloud sessions, have the environment's setup script do the same at
user scope: `claude plugin marketplace add aaroncroucher/bamboo-skills`, then
`claude plugin install bamboo@bamboo-skills`.

Or enable it for everyone working on a project by adding to the project's
`.claude/settings.json`:

```json
{
  "extraKnownMarketplaces": {
    "bamboo-skills": {
      "source": { "source": "github", "repo": "aaroncroucher/bamboo-skills" }
    }
  },
  "enabledPlugins": { "bamboo@bamboo-skills": true }
}
```

Then tell the skills where things live by adding this to the project's `CLAUDE.md`
(the values shown are the defaults; list only the ones that differ):

```markdown
## Bamboo skills

- Decisions: `docs/decisions/`
- Architecture docs: `docs/architecture/`
- Plans: `docs/plans/`
- Agent steering docs: (none)
- Walkthroughs: `e2e/walkthroughs/`
- Architecture view: `bamboo/architecture-view.md`
- PR size: 800 shipped lines
```

Architecture maps and reviews need no set-up: the main map is drawn from the code. To arrange it
your own way, or to tell the agent what your reviews should show, add
`bamboo/architecture-view.md` to the project. Its format is in
[review-format.md](plugins/bamboo/skills/architecture-review/review-format.md#the-projects-view).

To have agents open and merge PRs without being asked, also add:

```markdown
## PR process

After pushing a `claude/` branch, open its PR with the `bamboo:pr` skill, which also
squash-merges it once the plugin's merge hook allows it.
```

The skills own the shared formats: `bamboo:pr` holds the PR template and
`bamboo:adr` holds the ADR format. Keep no `.github/pull_request_template.md` and no
format `CLAUDE.md` in the decisions folders, so they can't drift from the skills.

and deny the other ways to merge, or to commit without a PR, in the project's
`.claude/settings.json`, so agents use the hooked tool:

```json
{ "permissions": { "deny": [
  "mcp__github__enable_pr_auto_merge", "Bash(gh pr merge:*)",
  "mcp__github__create_or_update_file", "mcp__github__push_files", "mcp__github__delete_file"
] } }
```

These stop the usual routes, not every one: an agent could still write to the default
branch from the shell. Only GitHub branch rules on the default branch stop that, so add
them where the repo's plan has them.

The merge hook only runs where the installed plugin has it, so an environment with
an old bamboo version merges unguarded. To block that, give the project its own
PreToolUse hook on `mcp__github__merge_pull_request` that runs the installed
plugin's `hooks/guard-merge.sh` and blocks if it is missing. The hook finds the
guard through the `installPath` of `bamboo@bamboo-skills` in
`~/.claude/plugins/installed_plugins.json`, passes the tool input to it on stdin,
and turns any exit other than 0 or 2 into a block.

## Run CI once per PR

Code PRs stay drafts until their review's findings are fixed. To save CI minutes, have a
project skip its checks on drafts. In each workflow that runs on pull requests:

```yaml
on:
  pull_request:
    types: [opened, synchronize, reopened, ready_for_review]

jobs:
  test:
    if: ${{ !github.event.pull_request.draft }}
```

`ready_for_review` is what starts the checks when the PR is marked ready; without it they
never run, and the merge guard blocks. Put the `if` on every job of a workflow or on none:
the guard notices a workflow that was skipped whole, not one skipped job beside others
that ran.

## Merge guard

The plugin ships a PreToolUse hook (`plugins/bamboo/hooks/guard-merge.sh`) on
`mcp__github__merge_pull_request`. It reads the PR through `gh api` and blocks the
merge unless the PR is open and not a draft, every check on its head commit passed
(one skipped while the PR was a draft must have run since), no review thread is unresolved, and a PR that changes anything but `*.md` carries
the `code-reviewed` label `bamboo:review-build` adds. The merge must name the head
commit it checked (`expectedHeadSha`). If it can't check, it blocks. When all of that
holds and the PR changes a file in any folder named `decisions`, it asks the human,
naming the files. A decisions folder must have that name to be found. A second hook
(`guard-merge-bash.sh`) blocks merging from the shell (`gh pr merge`, or `gh api` /
`curl` to a PR's merge endpoints), so agents merge with the checked tool. It
matches command text, so a disguised command can get past it, and a command that only
quotes those words (a commit message passed with `-m`, say) is blocked too: put such
text in a file (`git commit -F`).
See [the ADR](docs/decisions/2026-12-23-agents-merge-prs-and-ask-when-a-decision-changed.md).

## Changing a skill

Edit the skill under `plugins/bamboo/skills/`, open its PR with `bamboo:pr`. Cloud sessions
install the plugin fresh when they start, so every project's next new session gets
the change. Sessions already running keep the old version.

The plugin has no `version` on purpose, so each install takes the latest commit on
`main`. To freeze on a known-good state, tag a commit and add `"ref": "<tag>"` to
the marketplace `source` in the project's settings (or add the marketplace at that
ref in the setup script).

Check the structure with `claude plugin validate .` before pushing.

## License

MIT. See [LICENSE](LICENSE).
