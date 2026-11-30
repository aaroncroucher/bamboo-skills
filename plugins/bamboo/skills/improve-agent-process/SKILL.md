---
name: improve-agent-process
description: >-
  Use when the user wants to improve how their agents work — phrasings like
  "I want my agents to always/automatically do X", "set up a way to enforce Y",
  "make planning do Z", "stop the agent from doing X", or "improve how the agent
  does …". Diagnoses the real need, then chooses and scaffolds the most
  appropriate Claude Code steering mechanism (CLAUDE.md, rule, skill, subagent,
  hook, output style, or appended system prompt).
---

# Improve agent process

Turn a fuzzy "I want my agents to do X" request into the right, durable steering
artifact — instead of dumping prose into CLAUDE.md and hoping it sticks.

**Project paths.** Where this skill names a folder, use the path the project's
`CLAUDE.md` gives under its `Bamboo skills` heading. Without one, use the default shown.

- Decisions: default `docs/decisions/`.
- Agent steering docs (research, trial logs, a steering reference): no default.

If the steering docs folder holds a reference for the seven mechanisms, read it when
you need the detail behind the table below.

## Procedure

Work through these steps in order. Do **not** skip ahead to building something.

### 0. Inventory — find the process that already exists

Most problems are gaps in an existing process, not a need for a new one. Before
diagnosing, build a picture of what currently steers agents. Fetch first
(`git fetch origin`) and read from `origin/main`, not just the local checkout —
the session may be on an unrelated or stale branch.

- `CLAUDE.md` — process lines (PR process, code review, skill pointers).
- `.claude/skills/`, `.claude/agents/`, `.claude/rules/`, and hooks in
  `.claude/settings.json`.
- Plugins — installed by the cloud environment's setup script, or enabled in
  `.claude/settings.json` (`enabledPlugins`). Skills named
  `bamboo:<name>` come from the `bamboo` plugin's own repo; a change to one of
  them is a PR to that repo, not to this project.
- `.github/workflows/`. (The PR template and ADR format live in the `bamboo:pr` and
  `bamboo:adr` skills; a project copy of either is drift to remove.)
- The decisions folder(s) — ADRs that set or explain a process.
- The agent steering docs folder, if the project has one — steering docs, research,
  and trial logs.
- Open work: `git branch -r --list 'origin/claude/*'`, then
  `git diff --stat origin/main...<branch>` on any branch whose name touches the
  same area. An unmerged trial or proposal may already address the request.

Summarise for the user the existing process(es) relevant to the request, where each
lives, and any in-flight branch touching it. Carry this into every later step.

### 1. Diagnose — get to the bottom of what to fix and why

Don't take the request at face value. Get to the root cause before proposing anything:

- What behaviour is actually going wrong or missing today?
- What triggers it — every commit? only certain paths? only when planning? globally?
- How often does it happen, and what's the cost when it isn't done?
- Has a softer approach already been tried and failed (e.g. a CLAUDE.md note the model
  ignores under pressure or after compaction)?
- Which existing process from the inventory does this fall within, and why isn't it
  producing the right behaviour today — missing step, weak mechanism, or not triggering?
- Does this need to be **deterministic and unskippable**, or is **reliable guidance**
  enough? This single question drives most of the decision.

State the root cause and the real requirement in plain language, and confirm you've
understood it, before moving on.

### 2. Classify the need

**Prefer changing what exists.** If the inventory found a process that covers this
area, the default option is to fix or strengthen it in place — add the missing step,
or promote it to a stronger mechanism (e.g. a CLAUDE.md line becomes a skill or hook,
and the line becomes a pointer). Only create something new when nothing existing fits,
and never leave two mechanisms governing the same behaviour. If an unmerged branch
already addresses the need, build on it or tell the user, rather than duplicating it.

Map the diagnosed requirement to a mechanism:

| If the need is… | Use |
| --- | --- |
| "Every time X, always do Y" / a hard guardrail / "never do X" (e.g. tests before commit) | **PreToolUse hook** (`.claude/settings.json`), exit code 2 to block |
| A repeatable multi-step procedure or checklist (deploy, release, planning routine) | **Skill** (`.claude/skills/`) |
| A constraint that only applies to certain paths | **Path-scoped rule** (`.claude/rules/`, `paths:` frontmatter) |
| Stable facts, repo layout, conventions | **CLAUDE.md** (root index, keep < 200 lines) |
| Isolated / parallel investigation or a specialised role | **Subagent** (`.claude/agents/`) |
| Global tone or behaviour on every turn | **Output style** / `--append-system-prompt` |

Rule of thumb: if it **must** happen, it's a hook or a permission — not an instruction.
If it **should reliably** happen as a procedure, it's a skill. Prose in CLAUDE.md is the
weakest lever; reach for it only for facts.

### 3. Present 2–3 options with pros and cons, plus a recommendation

Never jump straight to one answer. Lay out the credible mechanisms for this need (often
hook vs rule vs CLAUDE.md). When an existing process covers the area, one option must
be "modify the existing process". Give each its trade-offs:

- **Reliability** — deterministic vs model-dependent.
- **Context cost** — always-on vs loads-on-demand vs zero (hooks run outside context).
- **Compaction behaviour** — survives long sessions or not.
- **Maintenance** — where it lives, who owns it, how it's tested.

Then state your **recommendation and why**. Use `AskUserQuestion` when there's a genuine
choice for the user to make.

### 4. Invite review, then iterate — do not implement prematurely

After presenting options, explicitly invite the user's comments and questions. Refine the
proposal with them. Only move on once the user has confirmed they're happy with the
chosen approach. Do not scaffold anything before that confirmation.

### 5. Scaffold the agreed artifact

Build it in the correct location with the right shape:

- **Hook** — `.claude/settings.json`, with a `PreToolUse` matcher (see the example below).
- **Skill** — `.claude/skills/<name>/SKILL.md` (or, for a skill shared across projects,
  the plugin that provides it — see below): frontmatter `name` + `description`, then a
  procedural body.
- **Rule** — `.claude/rules/<name>.md`: frontmatter `paths:` glob list, then the constraint.
- **CLAUDE.md** — add an index line, never a multi-step procedure.
- **Subagent** — `.claude/agents/<name>.md`: frontmatter `name`, `description`, optional
  `tools`/`model`, then the body that becomes its system prompt.

A `PreToolUse` hook that gates the Bash tool looks like:

```json
{
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "Bash",
        "hooks": [
          { "type": "command", "command": "$CLAUDE_PROJECT_DIR/.claude/hooks/<script>.sh" }
        ]
      }
    ]
  }
}
```

The hook receives the tool call as JSON on **stdin** (`.tool_input.command` for Bash).
**Exit 2 blocks** the call and returns stderr to the model; exit 0 allows it.

### 6. Verify

State concretely how to confirm the artifact works: for a hook, that exit 2 blocks the
gated command; for a skill, that it appears in the skill list and triggers on the
intended request; for a rule, that it loads when a matching path is touched.

## Anti-patterns to steer away from

- Designing from the local checkout alone — it may not be `main`, and it can't show
  unmerged trials on other branches.
- Adding a new mechanism alongside an existing one for the same behaviour, so the two
  drift or conflict.

- Putting "always do Y" prose in CLAUDE.md and expecting it to hold — it degrades under
  pressure, in long sessions, and after compaction.
- Letting CLAUDE.md grow past ~200 lines; keep it an index.
- Using a hook for a fuzzy, judgment-based step — that belongs in a skill.
- Building before diagnosing, or building before the user has agreed the approach.
