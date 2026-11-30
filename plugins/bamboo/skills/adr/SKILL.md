---
name: adr
description: >-
  Use whenever you are about to write, add, edit, supersede, rename or delete
  an Architecture Decision Record (ADR) — any file in the project's decisions
  folder(s) —
  including "Create ADR" tasks from a spec plan or the architecture hand-off.
  Checks the decision deserves an ADR, drafts it in chat, and gets the human's
  explicit approval of the decision and its reasoning before any file is written.
---

# ADR

The human reviews every ADR **before** it is written or pushed — the decision and,
just as much, the reasoning behind it (Context, Alternatives, Consequences). Approval
of an architecture doc or a plan does **not** cover the ADRs that come out of it.
This skill is the only path for changing anything in the decisions folder(s): writing,
editing, renaming or deleting a file all need the human's approval of the exact change
in chat first. Projects may back this up with `ask` permission rules and a shell
hook on those folders; never work around them.

**Project paths.** Where this skill names a folder, use the path the project's
`CLAUDE.md` gives under its `Bamboo skills` heading. Without one, use the default shown.

- Decisions: one or more folders (default `docs/decisions/`).
- Build notes: a section of the planning handover (default: its `Build notes` section).

Format rules: [format.md](format.md), in every project. Projects keep no copy of
the format, so it changes in one place.

## Procedure

### 1. Does it deserve an ADR?

Write an ADR only when **all** hold:

- **Durable** — it constrains work beyond the current change.
- **Hard to reverse** — data model, public API, storage, vocabulary, language,
  process, or a cross-cutting rule.
- **A real choice** — at least one credible alternative was rejected.
- **New** — not already stated by an accepted ADR or the approved architecture doc.

If any fails, don't write one. Say so in one line ("No ADR: <reason>") and move on.
Implementation details, restatements, and consequences of an existing ADR are not ADRs.

If you find more than three candidates in one task, list their titles with a one-line
reason each and ask the human which to draft — don't draft them all.

### 2. Draft in chat, not on disk

Write the full ADR in your message, in the template from the format rules. Its
Decision section ends with a sentence starting **Because**, giving the main reason.
Move detail the decision doesn't need to the build notes, and say what moved. Cut
anything Context and Decision both say.
Then, under it, give the reviewer what they need to judge the reasoning:

- **Weakest point** — the assumption most likely to be wrong, and what would change
  the decision.
- **Evidence** — what the reasoning rests on (spike result, measurement, source,
  existing ADR), or "judgement" if nothing firmer.
- **Conflicts** — any accepted ADR it touches or supersedes, or "none".

Do not create the file, stage text in a scratch file in the repo, or batch the ADR
into a larger commit before approval.

### 3. Gate on explicit approval

Ask in chat, after the draft: approve as written / approve with changes / reject.
Not in a question prompt: some clients hide the chat while one is open.
Iterate on the text until the human approves it. Silence, approval of the plan, or
approval of the architecture doc is **not** approval of the ADR.

If the human rejects it, record nothing. If the decision is still pending, don't
write a `Proposed` ADR to park it — leave it in the plan or architecture doc.

### 4. Write exactly what was approved

Write the approved text to `<decisions folder>/YYYY-MM-DD-<slug>.md` with the `Write` or `Edit` tool — never via Bash (`cat >`,
`tee`, `sed -i`, `git mv`), which would bypass any permission prompt the project sets on
these paths. Set `Status: Accepted` only because the human approved it in step 3.

To change an accepted ADR, run this skill for its whole reissue, never for part of
it; the only edit allowed to the old file is its status line (`Superseded`, linking
to the new ADR when it is in the same repo), shown to the human in the same approval.

## Verification

The skill is working if:

- No ADR file appears in a diff that wasn't shown in full in chat and approved first
- Each ADR draft in chat carries weakest point, evidence, and conflicts
- Tasks that don't warrant an ADR end with a one-line "No ADR: <reason>"
- Writes to the decisions folder raise a permission prompt, if the project sets `ask`
  rules on it in `.claude/settings.json`
