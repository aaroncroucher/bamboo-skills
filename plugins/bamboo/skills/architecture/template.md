# Arch change: [feature name]

- Status: Proposed
- Date: YYYY-MM-DD
- Goal: [one sentence — the user-visible outcome]

## Decisions

- In the context of [use case], facing [concern], we chose [option] over [main
  alternative], to achieve [quality], accepting [downside].

## Boundaries

```mermaid
flowchart LR
  new[new-module]:::changed --> existing[existing-module]
  classDef changed stroke-width:3px
```

| Module | Owns | Exposes | May depend on |
| --- | --- | --- | --- |
| new-module | [data/responsibility it alone owns] | [public interface] | existing-module |

## Acceptance

- **US-N [story title]** — Given [state], When [action], Then [observable outcome].

## Patterns

- [pattern name] — reference: `path/to/reference`; add another by [one line].
- [shape] — seen N/3, not yet a pattern.
