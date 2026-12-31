---
name: architecture
description: >-
  Use before planning any coding task — runs ahead of the spec skill. Triggers on
  "architect X", "what's the architecture for Y", "design the structure of Z", or
  any request to build, change, or refactor code. Proposes architecture options
  with trade-offs, gets human approval, and saves a concise architecture change
  doc that the spec skill plans against.
---

# Architecture

The human approves the architecture of every coding task. Planning and execution are
then delegated. This skill produces the approval artefact: a short **architecture
change doc** that humans review and agents load as context.

Run it before `spec`. `spec` reads the approved doc and plans within it.

**Project paths.** Where this skill names a folder, use the path the project's
`CLAUDE.md` gives under its `Bamboo skills` heading. Without one, use the default shown.

- Architecture docs: default `docs/architecture/`.
- Architecture view: default `bamboo/architecture-view.md`. Optional: how this project wants its
  maps and reviews to look. Read it before steps 5, 6 and 9 if it exists.

## Principles

Apply these when generating and judging options. They are the house view — cite them in
trade-offs.

1. **Encapsulate so drift is visible.** Every module has one owner of its data, a narrow
   public interface, and a declared list of what it may depend on. A diff that touches a
   module's internals or adds a dependency outside that list is a signal the change is
   altering behaviour it doesn't need to. Prefer deep modules (small interface, rich
   behaviour) and feature-local code (one change touches one folder) — agents pay in
   context and accuracy for every file they must load.
2. **Patterns at three, not before.** When the same shape appears three or more times
   (UI components, backend processing steps, handlers), propose a pattern: one canonical,
   tested reference implementation plus a short "to add another" note. Fewer than three →
   duplicate, and record the count so the next change can promote it. Agents copy
   concrete examples far more reliably than they follow prose.
3. **Tests come from user stories.** Acceptance tests are written from user stories in
   Given/When/Then form and exercise a module's **public interface only** — never its
   internals. This pins behaviour against regression while leaving the agent free to
   choose the implementation. Unit tests below that are the implementer's choice.
4. **Choose boring, reversible options.** Prefer existing libraries and already-used
   patterns; build only what is differentiating. Flag decisions that are hard to reverse
   (data model, public API, storage, vocabulary) — those deserve the human's attention.

## Procedure

### 1. Size the change

Read `ARCHITECTURE.md` (if present), the relevant ADRs, and the code the task touches.
Classify:

- **No architecture change** — fits inside existing modules, interfaces, and
  dependencies. Say so in one line, list the modules touched and the user stories that
  cover it, and ask for approval. Skip to step 9 (no doc saved, so no map or review).
- **Architecture change** — new module, new/changed public interface, new dependency
  edge, data-model or storage change, new pattern, or a cross-cutting concern.
  Continue.

If the task has no user stories, draft them (As a / I want / so that + Given/When/Then)
and confirm them with the user before continuing — they drive the tests.

### 2. Research

Look at how the codebase already solves similar problems, count repeated shapes (for
principle 2), and research established approaches for the domain. Note any
library/service that would make building unnecessary.

**Try what you assume about things you don't control.** List what the design relies on from outside
the codebase: how a third-party tool, API, cloud service, model, device or browser behaves, what it
allows, and that it exists where you need it. Reviews compare documents with documents and code, so
none of them can catch a wrong one. Try each against the real thing, at the version you'll use, as
soon as an option rests on it. A stand-in or the documentation shows only what someone believes.

- Keep each try small: one request, one command, one short session. Work in your scratchpad.
- If it doesn't hold, change the options before showing them.
- If you can't try it (it needs the human's account, device or money), write the exact steps, ask the
  human to run them, and wait for the result. If they'd rather not, they accept it by name in the doc.
- If trying it is a project in itself, propose a time-boxed spike first.

### 3. Present 2–3 options

For each **significant** decision (not every decision — only the hard-to-reverse or
boundary-shaping ones):

- A trade-off table: option | pros | cons | reversibility | encapsulation impact.
- A Mermaid diagram of the option where structure differs between options.
- Your recommendation and why, referencing the principles.

Invite questions. Answer them, revise options if the answers change the picture, and
use `AskUserQuestion` for the choice. **Hard gate:** do not write the doc until every
significant decision has a chosen option.

### 4. Write the change doc

Use [template.md](template.md). Keep it short:

- **Decisions** are Y-statements — one sentence each, chosen option plus the main
  rejected one.
- **Boundaries** open with a Mermaid diagram of the whole system: every top-level part
  and module, what is outside it and where it stores data, with the new parts and those
  likely to change coloured. Leave out only plumbing, and name what you left out.
- **Where each feature would live** has one row per piece of new functionality, naming the
  files it would add and change. It is a best guess, so the human can see the shape of the
  work and object early. It binds nobody: the plan may place things differently, and says
  where it does.
- **One thing to watch** is the place the change strains most. Omit it if there is none.
- **Modules** lists only modules added or changed. This table is the contract; the diagram,
  the feature table and the map are for orientation.
- **Outside assumptions** has one row for each thing tried in step 2, with its result.
- **Acceptance** lists user stories as Given/When/Then — these become the spec's
  acceptance tests.
- **Patterns** lists patterns introduced or reused, or a shape's occurrence count if it
  is below three.
- Omit any section that would be empty except Decisions and Acceptance.

Save to `<architecture docs>/YYYY-MM-DD-<slug>.md` with `Status: Proposed`.

### 5. Draft the interfaces

Before the plan is the time to show the human how modules would talk to each other: a change
costs a sentence now and a rewrite later. If the change adds or alters anything one module
offers another, draft every such signature, as "Interfaces" in
[review-format.md](../architecture-review/review-format.md) says. Leave out what stays inside a
module.

- Write them as real code in a scratch copy and type-check it. Doing so finds flaws that prose
  hides; fix the doc when it does.
- Ask of each: could the module work this out itself? Drop whatever a caller or author would have
  to declare that the module can already see.
- Keep what others *use* apart from what others *define* for the module to read.
- Save `interfaces.md` beside the doc as `YYYY-MM-DD-<slug>-interfaces.md` and link it from the
  Modules section.

The plan may refine a signature, and says where it does.

### 6. Map the proposal

Build the interactive map the `architecture-review` skill makes after a build, but of the
proposal: today's code with the proposed files and imports added on top. The human can open
each module, light up where a feature would live and step through how it would work. Follow
"Map a proposal" in [review-format.md](../architecture-review/review-format.md). It writes
nothing to the repository.

The tools read imports only from JavaScript and TypeScript. For code mostly in another
language, skip the map: leave its link out of the doc, say why there, and rely on the
diagram and the feature table.

The map checks the doc. If it shows a dependency the module table doesn't allow, or a
proposed file no feature needs, fix whichever is wrong.

### 7. Self-review

Before presenting, check:

- Every module in the table has Owns, Exposes, and May depend on filled in.
- The diagram, the feature table, the module table, the map and the interfaces agree: the same
  new files, modules and dependencies in each.
- Every outside assumption is in its table, and each was tried against the real thing or accepted by
  the human by name. Read each decision and story again for one you missed: a tool's flag, a quota,
  how an outside agent reacts to an answer.
- No acceptance criterion references internals (classes, tables, private functions).
- No pattern proposed with fewer than three occurrences.
- No contradiction with an accepted ADR — or, if one is intentional, it's called out
  as a decision.
- Nothing in the doc a reviewer could remove without losing a decision or contract.

### 8. Independent review

After the self-review, run the independent review in
[independent-review.md](independent-review.md): a fresh subagent checks the doc against
every accepted ADR and against the code. Fix or raise each finding as that file says,
and show the review on the artifact. Do not ask for approval before it has run.

### 9. Approve and hand off

Publish the map and the review artifact per [review-artifact.md](review-artifact.md) and give
the user the link — the human reviews on mobile, so the artifact is the review surface, not
the markdown. (For "no architecture change", the one-line summary in chat is enough.)
If the human asks for the map or page to look different, see "When the human wants it shown
differently" in the `architecture-review` skill.
On explicit approval, set
`Status: Approved`, then hand off to the `spec` skill with the doc path. `spec` must
include tasks to update `ARCHITECTURE.md` and to propose ADRs (via the `adr` skill) for
decisions that are durable beyond this change. Approving this doc does not approve those
ADRs.

## Verification

The skill is working if:

- Architecture options with trade-offs are presented before any plan exists
- Each approved change produces one short file in the architecture docs folder
- Every doc has a diagram of the whole system, a table of where each feature would live and,
  where the tools can read the code, a linked interactive map, and they agree
- Signatures between modules are drafted as code, checked, and shown before approval
- Each choice the human is asked to check says what they decided, what that would mean here and
  what the doc does instead, so they needn't ask why
- A mobile-friendly review artifact is published, linked in the doc, and reviewed
  before approval
- Every doc gets an independent review, which checks every accepted ADR, before
  approval is asked for, and the artifact shows its findings and how each was resolved
- No doc reaches the human with an outside assumption that is neither tried nor accepted by them
- Acceptance criteria are Given/When/Then over public interfaces
- Patterns are only proposed at three or more occurrences
- `spec` plans cite the architecture doc and don't reopen its decisions
