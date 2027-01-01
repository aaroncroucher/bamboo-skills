# Architecture docs and plans get at most two independent reviews before approval

- Status: Accepted; supersedes [Architecture docs and plans get an independent review before approval](2026-12-03-architecture-docs-and-plans-get-an-independent-review.md)
- Date: 2026-12-31

## Context

Authors miss flaws in their own work, and decisions they never opened. A fresh reviewer finds them, but compares documents only with documents and code. It can't show how an outside tool will behave, and docs that went through many rounds were still caught out that way.

## Decision

- Every architecture doc and plan is reviewed by a fresh subagent, with no session context, after the author's self-review and before the human is asked to approve it.
- The review checks it against every accepted ADR, quoting any conflict. It checks a plan against the code too.
- It reports any outside assumption neither tried against the real thing nor accepted by the human.
- The author fixes each finding or puts it to the human. The review page shows both.
- A material change runs the review again, up to two rounds. A third runs only while a blocking finding is open. Later changes are listed for the human as unreviewed.
- A material change after approval gets its own review, under the same limit.

Because a fresh reader finds what the author can't, and after two rounds what is left is mostly outside the documents.

## Alternatives

- **Review until nothing is found:** rejected. Rounds cost time, and can't test the outside world.
- **One round only:** rejected. Fixes to blocking findings would go unchecked.
- **Self-review only:** rejected. It missed a conflict and three blocking flaws.

## Consequences

- Approval comes sooner.
- Some late changes reach the human unreviewed, and say so.
