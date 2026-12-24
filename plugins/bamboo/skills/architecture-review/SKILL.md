---
name: architecture-review
description: >-
  Use when the human asks for an architecture review of a finished build ("review the
  architecture", "how did the architecture change", "architecture review"), or accepts the
  one-time offer made when the last phase of a build that had an architecture doc merges.
  Builds an interactive before/after map of what the build changed, posts the summary and
  findings in chat, and records only the findings the human decides to act on.
---

# Architecture review

The human approves architecture before a build but never sees what the build produced. This
review shows how the architecture changed across the whole build, so they can judge its
direction and pick refactors (ADR "Builds end with an architecture review").

It compares the code before and after the build. It is not a check against the approved
architecture doc, and it does not replace `ARCHITECTURE.md`.

**Project paths.** Where this skill names a folder, use the path the project's `CLAUDE.md`
gives under its `Bamboo skills` heading. Without one, use the default shown.

- Architecture docs: default `docs/architecture/`.
- Plans: default `docs/plans/`.

The tools live beside this file: `extract.mjs`, `build.mjs`, `viewer.html`, and the file
formats in [review-format.md](review-format.md). The `architecture` skill uses the same tools
to map a change before it is built. Work in your scratchpad; nothing but the
review record is committed.

## Procedure

### 1. Find the build

The build is the PRs that implemented one plan. Read the plan in the plans folder and its
architecture doc. On the default branch's first-parent history, take `base` as the commit
just before the first build PR (usually the merge of the architecture and plan PR) and `head`
as the last phase's merge. Confirm the range and its PRs with the human in one line.

### 2. Extract the facts

Write `config.json` (see the format): the repository's checkout (`repoDir`), the code's root
and its top-level parts as path prefixes. Use `ARCHITECTURE.md` for the parts. Then run

```sh
node <skill dir>/extract.mjs config.json > facts.json
```

Check the top level of `facts.json` against the code: every part present, test-only parts
marked, nothing large in the catch-all.

### 3. Write the review

Write `review.json` (see the format). Read the diffs, the PRs and the code; never write from
the plan. In particular:

- Name every outside actor and runtime connection the build added or changed.
- Arrange the top level, and any crowded level, in tiers.
- Write `about` only where the code has no description.
- Write a note for every changed top-level part and module.
- Write one call tree per new workflow, tracing each call and return value in the code.
- Look for refactors and drift. Check for module boundaries crossed or bypassed, one file
  becoming a shared contract, a module growing out of proportion, pattern docs that no longer
  match the code, shapes repeated three or more times with no pattern, and new runtime
  packages. Record good directions too. Each finding gives its evidence in numbers or paths.

### 4. Build and publish

```sh
node <skill dir>/build.mjs <dir>
```

`build.mjs` refuses a review that names an unknown node or a call without a return; fix what it
lists. Publish `index.html` as an Artifact with `facts.json` and `review.json` as its files,
and look at it once at phone width. Re-running a review of the same build updates the same
artifact.

### 5. Post the summary in chat

The page holds the map and the per-part notes; the numbers and findings go in chat:

- the range and PRs, source files and lines before → after, test files added, new runtime
  packages;
- one paragraph on what the build did to the architecture;
- the findings, numbered, kind first, each with its evidence and suggested change;
- the new workflows, one line each;
- the link to the page.

### 6. Record what the human decides

Ask with `AskUserQuestion` (multi-select) which findings to act on. Write
`<architecture docs>/reviews/YYYY-MM-DD-<slug>.md`:

```markdown
# Architecture review: <build>

- Range: <base>…<head> (#<first>–#<last>)
- Review: <artifact link>

## Acting on

- **<finding title>.** <one line: the change agreed>. Next: <architecture task, or where it is tracked>.
```

List only what the human chose; leave out dismissed findings. Open its PR with the `pr` skill.
Each refactor then starts as its own task through the `architecture` skill.

## Verification

The skill is working if:

- It runs only when the human asks for it or accepts the one-time offer at the end of a build.
- The map's facts come from `extract.mjs`, and `build.mjs` passes before anything is published.
- Every workflow step and return was traced in the code.
- The summary and findings appear in chat, not on the page.
- The committed review lists only the findings the human chose.
