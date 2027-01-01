# Independent review

Every architecture doc and every plan gets an independent review, and at most two rounds
of it, after the author's self-review and before the human is asked to approve it. The
author checks the ADRs they have in mind; a fresh reviewer finds the ones they never
opened, and the flaws they can't see in their own work.
See the ADR
[Architecture docs and plans get at most two independent reviews before approval](https://github.com/aaroncroucher/bamboo-skills/blob/main/docs/decisions/2026-12-31-architecture-docs-and-plans-get-at-most-two-reviews.md).

## Run it

Spawn a fresh subagent with the `Agent` tool (`subagent_type: "general-purpose"`, not
`fork`), so it reviews without this session's context. Run it in the foreground: the
next step depends on its findings. Prompt it with only the brief below, filled in.
Don't add your reasoning, the options you rejected or what you expect it to find.

```text
Review this <architecture doc | implementation plan> before a human approves it. You
have no other context; read the files yourself.

- Doc: <path>
- Drafted interfaces (architecture docs, if any): <path>
- Approved architecture doc it plans against (plans only): <path>
- Decisions folders: <paths>
- Repository root: <path>

1. ADR check. List every ADR with Status Accepted in the decisions folders. Read the
   Decision section of each. For every ADR the doc touches (same data, roles, paths,
   permissions, process or vocabulary), say whether the doc is consistent with it.
   Quote the ADR sentence and the doc sentence for any conflict. A conflict the doc
   calls out as an intentional decision is not a finding, but list it.
2. Outside assumptions. Find everything the doc relies on from a tool, service, model or device
   the project doesn't control. Each belongs in a table of outside assumptions, in the doc or in
   the architecture doc it plans against, with what happened when it was tried against the real
   thing. Report as blocking each one that is missing, or has neither a result nor the human's
   acceptance by name.
3. <Architecture doc> Check that each decision is coherent with the code and the other
   decisions, that every module row has its owner, interface and dependencies, and that
   acceptance stories use public interfaces only. Check that the drafted interfaces do what
   the decisions and acceptance stories need, and flag anything a caller or author must supply
   that the module could work out itself.
   <Plan> Check the plan against the code: every file, function and command it names
   exists or is created by an earlier task; each phase is safe to deploy on its own
   (data written by old code, config arriving before it's required, migrations that
   run against live data); every new role, secret, service or config key has its
   plumbing and its deploy and rollback steps; dependencies between phases and tasks
   are right; no task is too big for one sitting; each PR's estimated size is believable
   for the files it changes, and is within the project's limit or says why it can't be split.

Report:
- ADRs checked: the count, then one line per ADR the doc touches: title,
  consistent | conflict | intentional.
- Findings ranked blocking, important, minor. Each names the place in the doc, what is
  wrong, the evidence (file and line, or ADR quote) and a suggested fix.
Do not edit any file.
```

## Act on it

- Fix each finding in the doc, or, where fixing it would change a decision the human
  made, put it to the human as an explicit decision. Never drop a finding silently.
- A conflict with an accepted ADR is resolved one of three ways: change the doc; call it
  out as a decision for the human, with a reissue of the ADR through the `adr` skill; or
  show the reviewer misread, quoting both texts.
- Run the review again after any material change to the doc, **up to two rounds in all**. Run a
  third only while a blocking finding is still open. A change that only rewords doesn't need one.
- After the last round, list any material change it didn't cover for the human, as unreviewed.
- An amendment made after approval gets its own review, under the same limit.

## Show it

The review artifact gets an **Independent review** section in its explainer:

- how many rounds were run, and any change made since the last one;
- how many accepted ADRs were checked, and each conflict found with how it was resolved;
- the count of findings by rank, and one line per blocking or important finding saying
  how it was resolved.

Name the review in the PR body's Verification section.
