# Agents merge their own PRs, and ask first when a decision record changed

- Status: Accepted
- Date: 2026-12-23

## Context

Agents open a PR for every change. Architecture docs, plans and ADRs are approved in chat before their PR opens, and code PRs get an independent code review, so a human merge mostly adds delay. ADRs differ: later work treats them as settled, and only an instruction stops an agent from writing one that wasn't approved.

## Decision

The agent that opened a PR merges it once every check has passed, no review thread is unresolved, and, for a PR that changes code, the independent code review has posted. A merge is blocked automatically unless all three hold. If the PR changes a decisions folder, the human is then asked for permission, in a prompt that names the changed files. This applies in every project that uses bamboo.

Because the stage gates and code review already cover what a human would check at merge, except whether a decision record was really approved.

## Alternatives

- **Human merges for everything:** rejected. It repeats checks the stage gates already make.
- **A GitHub ruleset with auto-merge:** rejected. Each project would need its own repo settings.
- **An instruction with nothing enforcing it:** rejected. Nothing would stop a merge before checks or the review finish.
- **Opt-in per project:** rejected. One rule everywhere keeps projects alike.
- **All docs-only PRs wait for the human:** rejected. Only decision records bind later work.
- **Guard shell commands that touch a decisions folder:** rejected. It interrupts reads and can't catch every write.

## Consequences

- Work lands without waiting for the human, except when a decision record changed.
- Mistakes that only reading the diff would catch can land, and are fixed by a new PR.
- Merging depends on the bamboo plugin being installed, and is blocked whenever the conditions can't be checked.
- The human can still stop any merge by leaving a review comment.
