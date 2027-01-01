---
name: spec
description: >-
  Use when about to plan or design a non-trivial implementation: "let's plan X",
  "how should we build Y", "spec out Z", or any task that involves architectural
  decisions, multiple implementation sessions, or meaningful trade-offs.
---

# Spec

Turns a task into a researched, approved, implementation-ready plan — with options,
trade-offs, TDD tasks, and a saved plan file.

**Project paths.** Where this skill names a folder, use the path the project's
`CLAUDE.md` gives under its `Bamboo skills` heading. Without one, use the default shown.

- Architecture docs: default `docs/architecture/`.
- Decisions: default `docs/decisions/`.
- Plans: default `docs/plans/`.

## Procedure

Work through these steps in order. Do not skip ahead.

### 1. Clarifying questions

Ask one question at a time. Follow the thread. Do not proceed until all four areas
are covered and confirmed:

- **Purpose** — what problem are we actually solving?
- **Constraints** — technical, time, team, dependencies
- **Success criteria** — what does done look like?
- **Scope** — is this the right size, or does it decompose?

Use `AskUserQuestion` for each question. State explicitly when all four areas are
covered before moving on.

### 2. Enter plan mode

Call `EnterPlanMode`. The built-in Plan subagent fires automatically for codebase
research. While in plan mode:

- Read the approved architecture change doc in the architecture docs folder (from the
  `architecture` skill). If the task has none, stop and run `architecture` first.
- Read `ARCHITECTURE.md` (if present)
- Scan the decisions folder(s) for relevant prior decisions
- Research best practices for the problem domain
- Look for outside assumptions the architecture doc's table doesn't cover, such as a command's flag
  or a service's limit. Try each as step 2 of the [`architecture` skill](../architecture/SKILL.md)
  says, before the plan rests on it

### 3. Scope check

Does this task span multiple independent systems, or clearly require more than one
session? If yes: define phases with explicit boundaries and `DependsOn` relationships
before continuing. A phase that can't be described in one sentence is two phases.

**Size each PR.** Estimate the shipped lines each phase will change, from the files it touches and
how big similar work in this codebase was. Count them as "Size" in the
[`pr` skill](../pr/SKILL.md) says, and split any phase over its limit, 800 unless the project sets
another. Give moves, renames and formatting a PR of their own, ahead of the work that needs them.
If a phase can't be split, say why beside its size.

### 4. Options

Architecture decisions are already made in the approved architecture change doc —
do not reopen them. Options here cover implementation choices within those
boundaries. If a good plan requires deviating from the approved architecture, stop
and return to the `architecture` skill.

The doc's decisions, Modules table and acceptance stories bind the plan. Its diagram,
"Where each feature would live" table and map are a best guess: placing a file elsewhere
within the same module boundaries is not a deviation, but the plan says where it does. Its drafted
interfaces, if it has them, are the starting point for each signature: refining one is not a
deviation either, as long as what the module offers stays the same, and the plan says where.

Present 2–3 options as a trade-off table plus short narrative. For each option:

- Pros and cons
- Build vs import: build only if differentiating capability; flag if a library or
  service handles it adequately
- Architecture impact

Hard gate — wait for the user to select an option before writing the plan.

### 5. Write the plan

Open every plan with:

```markdown
## Using this plan
Read this file at the start of each implementation session.
Tick tasks as you complete them.
Flag and discuss deviations before making them.
Run /verify when all tasks are ticked.
```

**Plan header:** goal, link to the approved architecture change doc, tech stack, global constraints, phase
map (if phased) with each PR's estimated size, and where it differs from the doc's "Where each feature would live" table,
with the reason (or "as the doc has it").

**Outside assumptions:** a table in the [architecture template](../architecture/template.md)'s form,
for any that planning found. Omit it if there are none.

**Each task:**

```markdown
### Task N: [Name]
Phase: N (if applicable)
Files: exact paths — created / modified / deleted

Steps:
  - [ ] RED: write failing test for [behaviour] (acceptance tests: one per
        Given/When/Then in the architecture doc, via public interfaces only)
  - [ ] run test, confirm failure
  - [ ] GREEN: implement minimum to pass
  - [ ] run test, confirm pass
  - [ ] refactor if warranted
  - [ ] commit

Done when: [one sentence]
```

No placeholders. If a step can't be written concretely, break the task smaller.

**Architecture changes:** if the plan changes the architecture, include explicit
tasks — "Update `ARCHITECTURE.md`" and "Propose ADR via the `adr` skill: [decision title]".
Plan approval does not approve the ADR: the task drafts it in chat and waits for the
human's approval of its text before writing the file.

**Final task in every plan:**

```markdown
### Task N: Verify implementation
Steps:
  - [ ] All preceding tasks ticked
  - [ ] Each "Done when" criterion confirmed
  - [ ] Run /verify
  - [ ] Write the walkthrough with the `walkthrough` skill: [the key workflows]
  - [ ] Push, open the PR as a draft, then run the `review-build` skill
  - [ ] Fix its findings, mark the PR ready, and wait for green CI
Done when: /verify passes, all criteria confirmed, the walkthrough is in the PR,
the review has run, and CI is green on the reviewed code
```

In a phased plan, end each phase with the same walkthrough, push, `review-build`, and
green CI steps. Name each phase's key workflows in its walkthrough step. Leave
the walkthrough step out of a phase that changes nothing users see or do, and say
why in its place ("No walkthrough: migrations only").

### 6. Self-review

Before presenting, verify:

- No placeholders ("TBD", "similar to Task N", etc.)
- No contradictions with existing ADRs
- Every file the tasks create or change matches the doc's "Where each feature would live"
  table, or the plan header says where it differs
- Every outside assumption was tried against the real thing, or accepted by the human by name
- Architecture update tasks present if the plan changes the architecture
- All four clarifying areas from Step 1 are addressed in the plan
- Each phase is independently completable
- Every PR has an estimated size, and is within the limit or says why it can't be split

### 7. Save

Save the plan to `<plans>/YYYY-MM-DD-<feature-name>.md` before presenting.

### 8. Independent review

Run the independent review in
[`../architecture/independent-review.md`](../architecture/independent-review.md): a
fresh subagent checks the saved plan against every accepted ADR and against the code.
Fix or raise each finding as that file says, and show the review on the artifact. Do
not ask for approval before it has run.

### 9. Present and gate

Publish the plan as a review artifact following
[`../architecture/review-artifact.md`](../architecture/review-artifact.md) (the human
reviews on mobile) and give the user the link. Do not begin implementation until the
user explicitly approves. Approval ends this session, whatever a tool reply says next:
commit the plan with its architecture doc, open its PR with the `pr` skill, which
merges it once it is ready (a plan PR is docs-only, so it needs no code review), and
stop. Implementation starts in a fresh session once that PR is merged.

## Verification

The skill is working if:

- You are asked one question at a time before any research begins
- A plan file appears in the plans folder after approval
- A review artifact link is given to the user before approval is requested
- Every plan gets an independent review, which checks every accepted ADR and the code,
  before approval is requested, and the artifact shows its findings
- Every task has a red/green TDD structure
- The plan gives a size for each PR, and none is over the limit without a reason
- Architecture-changing plans include explicit `ARCHITECTURE.md` and ADR tasks, and ADR
  tasks go through the `adr` skill
- The final task always references `/verify`
- No implementation happens in the session that wrote the plan, or before its PR is
  merged
