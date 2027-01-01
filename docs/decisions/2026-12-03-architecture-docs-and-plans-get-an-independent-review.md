# Architecture docs and plans get an independent review before approval

- Status: Superseded by [Architecture docs and plans get at most two independent reviews before approval](2026-12-31-architecture-docs-and-plans-get-at-most-two-reviews.md)
- Date: 2026-12-03

## Context

An independent review of a plan, run by a fresh subagent, found real problems that the author's self-review had missed, and they needed fixing before the build. The same plan's architecture also broke an accepted ADR. The author's self-check didn't catch it, and the human only caught it later. Neither independent review nor a reliable ADR check is part of the process.

## Decision

- Every architecture doc and every plan gets an independent review after the author's self-review and before the human is asked to approve it. A fresh subagent with no session context runs it.
- The review checks the doc against every accepted ADR in the project. It names each ADR the doc touches and says whether the doc is consistent with it, quoting any conflict.
- A plan's review also checks the plan against the code: what it names exists, each phase is safe to deploy on its own, and no task is too big.
- The author fixes each finding, or puts it to the human as an explicit decision. The review page shows what was found and how each finding was resolved.
- A material change to the doc after review runs the review again.

Because an author can't see a decision they never opened, and the human approving the doc can't be expected to check every accepted ADR.

## Alternatives

- **Self-review only:** rejected. It missed an ADR conflict and three blocking flaws that a fresh reviewer or the human then found.
- **A separate review skill that the architecture and spec skills call:** rejected. That would be two places governing the same step, and one more skill that has to be triggered.
- **A CI check that the doc has an ADR section:** rejected. It checks that the section exists, not that the doc agrees with the ADRs.
- **Leave the ADR check to the human:** rejected. They review on a phone and can't hold every ADR in mind.

## Consequences

- Conflicts with accepted ADRs surface as explicit decisions before approval, instead of drifting in unnoticed.
- Each architecture doc and plan takes one more subagent run, a few minutes, before the human sees it.
- The review depends on the model. It makes misses less likely but can't rule them out.
- The human sees, on the review page, which ADRs were checked and what was found.
