# Builds end with an architecture review

- Status: Accepted
- Date: 2026-11-24

## Context

The human approves each build's architecture before planning, but never sees the
structure the build produced. A multi-phase build lands over several sessions and
PRs. ARCHITECTURE.md records the result as prose, and the code review checks one
PR's correctness, not how the structure moved across the whole build. Drift and
refactor opportunities go unseen.

## Decision

- Every build that had an architecture doc ends with an architecture review. The
  agent offers it once, when the last phase merges, and the human runs it in its
  own session, then or later.
- The review shows how the architecture changed across the whole build, so the
  human can judge its direction and spot refactors. It compares the code before
  and after the build. It does not check the code against the approved
  architecture doc, and it does not replace ARCHITECTURE.md.
- The human decides which findings to act on. Only those are recorded, and each
  refactor starts as its own task through the architecture skill.

Because architecture is only approved as intended, and drift only shows in the
structure as built across a whole build.

## Alternatives

- No review after the build: rejected. Drift stays unseen until it is expensive.
- Run it automatically at the end of every build, like the code review: rejected.
  It is useless without the human's attention.
- Run it only when asked: rejected. Nothing reminds the human after a long build.
- Review each PR's architecture instead: rejected. Drift shows across the build,
  not within one PR.
- Compare against the approved architecture doc: rejected. That checks the plan
  was followed, not where the architecture is heading.
- Record every finding: rejected. Dismissed findings would read as decisions.

## Consequences

- The human sees the built structure once per build and picks refactors with
  evidence in front of them.
- Each build that had an architecture doc gains one optional session.
- Refactors arrive as their own architecture tasks rather than inside the next
  feature build.
