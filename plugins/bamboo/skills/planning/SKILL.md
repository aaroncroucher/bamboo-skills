---
name: planning
description: >-
  Use when the user starts a planning session with a planning handover doc,
  usually with zipped ADRs and use-case docs attached, or says "continue the
  handover". Also use in a coding session when they ask to pack the repo's ADRs
  for a planning session.
---

# Planning

## Start of a planning session

Take this as the user's opening message:

> Continue through the handover. Here is everything so far. ADRs the handover
> records as approved are approved, even if their status line hasn't been updated.
>
> Work through the handover doc one by one. For each decision to be made, give a
> summary of why it matters, what the key considerations are, and well-researched
> options with pros and cons. Search online for best practice, if needed.
>
> One by one — let's go.

Read the handover in full. Unzip each ADR archive into its own folder, and read the
ADRs the next decision touches. Then brief the next open decision.

When the user approves a decision, write its ADRs with `Status: Accepted` and update
the handover. Detail the ADRs leave out (formats, numbers, wiring, one release's
specifics) goes in the handover's build notes section, under the decision's queue ID.

## Starting from nothing

If the user starts with no handover and no ADRs, help them build both:

- Ask about the goal and use cases, one question at a time, until there is a test
  scenario: a short story in numbered steps that shows what done looks like.
- On this first session only, attach the project's repo, read-only, and zip its
  decisions folder yourself. Later sessions work from the files the user attaches.
- Draft the start of a handover doc: the goal, the test scenario, where things stand,
  a queue of decisions to make (ID, decision, why it matters, status), in the
  order the scenario needs them, and an empty build notes section. Send it with
  the ADR zip, then brief the first decision.

## End of a planning session

When the user asks for the files, send:

- `<project>-adrs-<YYYY-MM-DD>.zip`: the ADRs written this session
- the updated handover
- any new planning docs, such as a new version of a use case

Never commit, push or open a pull request. The user takes the files into a coding
session.

## Packing inputs, in a coding session

Zip the repo's decisions folder (the path under `Bamboo skills` in `CLAUDE.md`) into
`<project>-adrs-<YYYY-MM-DD>.zip` and send it with the handover, for the user to
attach to the next planning session. Change nothing in the repo.
