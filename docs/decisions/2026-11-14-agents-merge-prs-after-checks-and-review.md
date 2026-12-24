# Agents merge their own PRs once checks and review are done

- Status: Superseded by [Agents merge their own PRs, and ask first when a decision record changed](2026-12-23-agents-merge-prs-and-ask-when-a-decision-changed.md)
- Date: 2026-11-14

## Context

Agents open a PR for every change, and the human merged each one. Architecture docs,
plans and ADRs are now approved in chat before their PR opens, and code PRs get an
independent code review. Waiting for a human merge adds a delay but no extra check.

## Decision

The agent that opened a PR merges it once every check has passed, no review thread
is unresolved, and, for a PR that changes code, the independent code review has
posted. A merge is blocked automatically unless all three hold. This applies in
every project that uses bamboo.

Because the stage gates on architecture, plans and ADRs, plus code review, already
cover what the human checked at merge time, a human merge only adds delay.

## Alternatives

- Keep human merges: rejected. It repeats checks the stage gates already make.
- A GitHub ruleset with auto-merge: rejected. Each project would need its own repo
  settings.
- An instruction to the agent with nothing enforcing it: rejected. Nothing would
  stop a merge before checks or the review finish.
- Opt-in per project: rejected. One rule everywhere keeps projects alike.
- Docs-only PRs wait for the human: rejected. They're approved in chat before the
  PR opens.

## Consequences

Work lands without waiting for the human, and the next task can start on the
default branch straight away. In return, mistakes only reading the diff would catch
now land and get fixed by a new PR. Merging depends on the bamboo plugin being
installed, and a merge is blocked whenever the conditions can't be checked. The
human can still stop any merge by leaving a review comment.
