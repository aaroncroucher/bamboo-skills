# Review artifact

Humans review architecture docs and plans on a phone, where raw markdown renders
poorly. Every doc that needs approval is also published as an Artifact. The
markdown file in git stays the source of truth; the artifact is the review view.

Before writing it, call `Artifact` with `action: "quickstart"` and load the
`artifact-design` skill (and `artifact-diagramming` if you draw diagrams).

## Shape

Two parts, one page:

1. **Explainer** — what the change does, in plain language, for a reader who has not
   seen the code. Include: what a person can do after this change; a diagram of the
   moving parts; for an architecture doc, where each feature would live, with a link to
   the interactive map if there is one, described as a best guess; one or two walkthroughs of key flows (sequence diagrams); where the
   doc goes beyond existing ADRs (the decisions to check before approving); the
   independent review's results (see [independent-review.md](independent-review.md));
   what is deliberately left for later; a short glossary if new terms appear.
2. **The doc, rendered** — a faithful rendering of the markdown file: every decision,
   the feature and module tables, acceptance stories. Nothing added, nothing dropped. For a plan,
   render every task with its checkboxes and "Done when".

For a plan, the explainer is shorter: goal, phase map, risks, the order of work, and
the independent review's results.

## Mobile rules

- One reading column; 16px side gutters; no horizontal page scroll.
- Tables become stacked cards under ~680px (`data-label` per cell).
- Diagrams scroll inside their own box; keep them narrow.
- A contents list at the top linking to sections.
- Light and dark themes.

## Publishing

- Publish once the independent review has run and its findings are resolved, before
  asking for approval.
- Give the user the link in chat and ask for approval from it.
- When the doc changes after feedback, update the same artifact (pass its `url`);
  never create a second one. Update the map too if where things live changed.
- The map is its own artifact, because it needs its data files beside it. Publish it first,
  so the doc and the review page can link to it.
- Put the artifact link in the doc's header (`Artifact: <url>`) and in the PR body.
