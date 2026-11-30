# ADR format

The format for Architecture Decision Records (ADRs) in every project. Projects keep no copy of it.

## Principles

Keep each ADR short enough to read in a minute — the smallest record a future reader (human or AI) can act on without follow-up questions.

- **One decision per file.** Two decisions → two ADRs.
- **Self-contained.** State the decision and its reasons inline. Links are extras, never required to understand the record.
- **Assertive.** Write the decision as a plain statement of fact ("We use X"), not a discussion.
- **No repetition.** Context gives the motivation and what bears on the decision; Decision says concisely what is decided. Neither restates the other.
- **Only what the decision needs.** Keep what would change the decision, and long-term choices unlikely to change. Formats, numbers, wiring and one release's specifics go to the build notes section of the planning handover.
- **Whole, never in part.** Don't rewrite an accepted ADR or supersede part of one. To change any part, reissue it whole as a new ADR and mark the old `Superseded`, linking to it when it is in the same repo.

## File naming

`YYYY-MM-DD-decision-title.md`, dated when the decision was made — e.g. `2026-06-25-concise-adr-format.md`. Dates avoid a shared sequence counter, so records written on parallel branches never collide; the title slug keeps same-day files unique.

## Template

```markdown
# Short decision title

- Status: Accepted
- Date: 2026-06-24

## Context

Why a decision is needed and the forces that bear on it. Lasting reasons, not one release's needs. Value-neutral, a few sentences.

## Decision

What we decided, stated plainly and concisely. Bullets are fine for the parts of a larger decision.

Because <the main reason, in one sentence>.

## Alternatives

- **An option we weighed:** rejected. Why, in a line.

## Consequences

- What gets easier, what gets harder, and the trade-offs we accept, one per bullet.
```

These six elements — title, status/date, context, decision, alternatives, consequences — are the whole record. Keep **Alternatives** to a line per option: it records the paths not taken so we don't unintentionally retread them, but it's a list, not an essay. End **Decision** with one sentence starting *Because*: the main reason, so a reader who skims only the decision still knows why. Add nothing beyond these six unless it earns its place.

## Status values

- **Proposed** — under discussion
- **Accepted** — in use; set only after the human approved the text via this skill
- **Superseded** — replaced by a newer ADR or no longer in force (link to the replacement when it is in the same repo)
