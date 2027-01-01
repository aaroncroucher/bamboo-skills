# Arch change: [feature name]

- Status: Proposed
- Date: YYYY-MM-DD
- Goal: [one sentence — the user-visible outcome]

## Decisions

- In the context of [use case], facing [concern], we chose [option] over [main
  alternative], to achieve [quality], accepting [downside].

## Boundaries

The diagram, the feature table and the map are a best guess at where the work lands, not
a commitment: the plan may place things differently where the code argues for it, and says
where it does. The Modules table is the contract. The [interactive map]([artifact link])
opens each part down to its files.

```mermaid
flowchart TB
  user([users]) --> web[web]:::changed --> api[api]
  api --> new[new-module]:::new --> existing[existing-module]:::changed
  api --> other[other-module]
  existing --> db[(database)]
  classDef new fill:#dff2e6,stroke:#1b7f45,color:#111,stroke-width:3px,stroke-dasharray:6
  classDef changed fill:#fbedd3,stroke:#a35f00,color:#111,stroke-width:2px
```

Green and dashed: new. Amber: likely to change. Grey: not touched.

### Where each feature would live

| Feature | New | Changes |
| --- | --- | --- |
| [what a person can now do] | `path/new-file` | `path/existing-file` (what changes, if not obvious) |

**One thing to watch:** [a module growing out of proportion or a boundary under strain,
in numbers, and what would trigger acting on it]

### Modules

| Module | Owns | Exposes | May depend on |
| --- | --- | --- | --- |
| new-module | [data/responsibility it alone owns] | [public interface] | existing-module |

The signatures are drafted in [interfaces](YYYY-MM-DD-[slug]-interfaces.md). The plan may refine
one, and says where it does.

## Outside assumptions

What this relies on from things we don't control, and what happened when each was tried.

| We assume | What rests on it | How it was tried | Result |
| --- | --- | --- | --- |
| [how an outside tool, service or person behaves] | [the decision or story that fails if it's wrong] | [what was run, against which version, and when] | Held / held, except … / not tried: accepted by [the human], because … |

## Acceptance

- **US-N [story title]** — Given [state], When [action], Then [observable outcome].

## Patterns

- [pattern name] — reference: `path/to/reference`; add another by [one line].
- [shape] — seen N/3, not yet a pattern.
