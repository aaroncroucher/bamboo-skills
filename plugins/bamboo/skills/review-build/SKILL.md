---
name: review-build
description: >-
  Use exactly once, at the very end of a build — when every task in the plan
  phase (or the whole coding task) is done, pushed to an open PR, and the
  project's checks pass in this session. Runs /code-review in a fresh subagent with no build context and posts
  the findings to the PR. Only for sessions that changed code. Never offer,
  suggest, or mention code review at any other point.
---

# Review build

Runs one independent code review when a build is finished. The human does not
start it and is not asked first.

## When to run

Run only when **all** of these hold. If any fails, do not run and do not mention
review:

- [ ] Every task in the current plan phase (or the whole task, if unplanned) is
      ticked — nothing left to build.
- [ ] All commits are pushed and the PR is open, normally as a draft.
- [ ] The project's checks (its tests, lint and the rest of what CI runs) pass on the
      latest commit in this session, except any that can't run here. Don't wait for CI:
      it may skip drafts, so that it runs once, after the review's fixes. If CI did run
      on that commit, it is green.
- [ ] You are not waiting on the human for an answer.
- [ ] The PR changed code: `git diff --no-renames --name-only origin/<base>...HEAD`
      (`<base>` is the PR's base branch) lists at least one file that is not
      `*.md`. `--no-renames` lists a file renamed to `.md` under its old name
      too, the way the merge hook counts it.
      Docs-only, ADR, and planning PRs are never reviewed.
- [ ] No automatic review has run on this PR yet: it has no `code-reviewed`
      label. One per PR — fixes pushed in response to its findings do not
      trigger another.

## Procedure

1. Spawn a fresh subagent with the `Agent` tool (`subagent_type:
   "general-purpose"`, not `fork`) so it reviews without the build context.
   Prompt it with only:

   > Run the `code-review` skill with args `<PR URL> --comment`. Report back the
   > number of findings posted, one line each.

   Give the PR's full URL, never its number alone: a number means a PR in whichever
   repo the subagent starts in, so the comments can land on the wrong one.

2. Once the subagent reports back, add the `code-reviewed` label with the
   add-labels endpoint, which appends and leaves other labels alone:
   `gh api -X POST repos/<owner>/<repo>/issues/<PR number>/labels -f "labels[]=code-reviewed"`.
   Don't use `mcp__github__issue_write` for this: it replaces the whole label
   list, so a label added meanwhile would be lost. Add it only after the review
   has posted, even with zero findings: the bamboo merge hook won't merge a code
   PR without it.
3. Tell the human in one line that the review ran and how many findings it
   posted.
4. The findings land as PR review comments, which reach this session through
   the PR subscription. Handle them as normal review comments. Then mark the PR
   ready so CI runs on the reviewed code, and check whether it can merge (`pr`
   skill, steps 4 and 5) — straight away if the review posted no findings, since
   no further event may arrive.

## Verification

The skill is working if, across a build session:

- Review is never offered or mentioned mid-build or alongside a question.
- Exactly one review runs per code PR, after the last task and before CI is paid for, and
  the PR is labelled `code-reviewed` only after it has posted.
- Docs-only PRs get no review.
