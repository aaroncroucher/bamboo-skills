---
name: walkthrough
description: >-
  Use when a build phase (or an unplanned coding task) changes what users see or
  do: before its PR is pushed, write the walkthrough, a Playwright script of its
  key workflows that is recorded as videos on the running app for the human to
  watch. Also use when asked to "record a walkthrough", "make a video of" a
  workflow, or to set walkthroughs up in a project; and, where the project's
  trigger is `session`, right after the PR merges and deploys, to record and send
  the videos.
---

# Walkthrough

After each phase ships, the human reviews its UI and workflows by watching videos of
the deployed app really being used. This skill writes those videos' scripts during
the build and gets them recorded and delivered. The human watches and judges; the
videos replace neither tests nor their own use of the app.

**Project paths.** Where this skill names a folder, use the path the project's
`CLAUDE.md` gives under its `Bamboo skills` heading. Without one, use the default.

- Walkthroughs: default `e2e/walkthroughs/`, inside the app's folder.

## How it is built

The parts are split so a project can change how it signs in, where the app runs, and
how videos are recorded and delivered, without changing any script.

- **Fixed:** `core/walkthrough.ts`, the interfaces and the one fixture every script
  uses. A script gets a signed-in `page` and `walk` (`caption`, `mask`, `pause`) and
  never signs in or starts the app itself. Projects copy `core/` unchanged; change
  it here, in `templates/core/`, run `templates/selftest/`, and copy both again.
- **Swappable**, chosen in the project's `walkthrough.setup.ts` and its CI:
  - **Sign-in**, a module in `sign-in/` implementing `SignIn`: how the browser gets
    signed in.
  - **Target**, a module in `target/` implementing `Target`: where the app runs.
  - **Trigger**: what starts recording and where the videos go. Not code in the
    fixture: a workflow file, or this session.

The options built so far, one page each in [options/](options/):

| Part | Option | Use when |
| --- | --- | --- |
| Sign-in | [`none`](options/sign-in-none.md) | The workflows need no account |
| Sign-in | [`workos-password`](options/sign-in-workos-password.md) | WorkOS AuthKit with a sealed-session cookie |
| Target | [`deployed`](options/target-deployed.md) | The app is already running at a URL (production after a deploy) |
| Target | [`local`](options/target-local.md) | The run starts the app from a command and stops it after |
| Trigger | [`ci-post-deploy`](options/trigger-ci-post-deploy.md) | A workflow records after each successful deploy and comments on the merged PR |
| Trigger | [`session`](options/trigger-session.md) | This session records in its own container and sends the videos in chat |

To add one (Cognito sign-in, a staging target, another CI), follow
[options/adding-an-option.md](options/adding-an-option.md).

## Procedure

### 1. Set up, once per project

Skip if the walkthroughs folder already has `walkthrough.setup.ts`.

1. With the human, choose one sign-in, one target and one trigger. Use
   `AskUserQuestion` with the options above, plus "a new option" where none fits.
   Where the app runs, and as whom, is their call: recording production writes real
   data into the app.
2. Copy into the walkthroughs folder: `templates/core/`, the chosen modules from
   `templates/sign-in/` and `templates/target/` (keep their folders), and
   `templates/{fixture.ts,walkthrough.setup.ts,playwright.config.ts,tsconfig.json,to-mp4.sh,.gitignore}`,
   and `templates/selftest/`: the core's own browser tests. Run them in the project's
   CI on every pull request (`npx playwright install --with-deps chromium`, then
   `npx playwright test -c <folder>/selftest/playwright.config.ts`): masks are what
   keep secrets out of videos.
   Set the imports in `walkthrough.setup.ts` to the chosen modules. Fix
   `tsconfig.json`'s `extends` to the project's own, and exclude the folder from the
   project's main tsconfig if that has no DOM types: the overlay runs in the page.
3. Set up the trigger as its option page says, and write the human's one-time steps
   (accounts, secrets) where the project keeps setup docs.
4. Write `baseline.walk.ts`: the app's main workflow as it is today. Its first
   recording proves the pipeline end to end.
5. Add `- Walkthroughs: <folder>` to the `Bamboo skills` heading in `CLAUDE.md`, and
   a short section to the app's README: how to record by hand.

### 2. Choose the workflows

Read the phase's tasks (or the coding task) and list what a user can now do that
they couldn't, or does differently. From those, pick the **key workflows**: 1 to 4,
each a thing a user sets out to do, from where they start to the result they see.
Prefer the workflows the phase's "Done when" lines name.

If nothing a user sees or does has changed (a migration, a backend-only phase), write
no walkthrough. Say so in one line in the PR body (`No walkthrough: <reason>`).

Name the file after the phase, `phase-<N>.walk.ts`, or after the task's slug when
unplanned. One `test(...)` per workflow: each test is one video, and its title is
the video's name, so make it say the workflow (`Agents: add an agent and copy its
key`).

### 3. Write the script

- Import `test` and `expect` from `./fixture`. Never sign in, start the app or read
  credentials in a script.
- Open each workflow with `walk.caption(...)` saying, in the user's words, what they
  are about to do. Caption every step that changes what is on screen.
- After each step, `expect` the result the user would see, by role and label. A
  broken workflow must fail the run, not record a video of nothing happening.
- Call `walk.mask(selector)` **before** any secret appears (a key shown once, a
  token, an address), and revoke or delete what it revealed at the end.
- Create the data you use, with names that can't collide (`Walkthrough task
  <timestamp>`), and change or delete only that. The target may be production.
- `walk.pause()` after a result worth seeing. Don't wait on time otherwise.
- Keep each workflow under about two minutes.
- Where a workflow has a non-browser side (an agent, an SDK, a webhook), drive it
  from the script through the app's public API with the same care, and show its
  effect in the browser.

### 4. Check it

- Run the project's typecheck and lint over the walkthroughs folder.
- Record it once if a target is reachable from here (the `local` target, or
  `deployed` with the sign-in's values available), and look at frames of the video
  (`ffmpeg -ss <s> -i <mp4> -frames:v 1 <png>`): captions readable, masks covering,
  each result visible. If it can't be reached from here, say so in the PR: its
  first recording is after the deploy.
- Add the file to the phase's PR with the rest of the phase. It's reviewed with the code.

### 5. Deliver

Follow the trigger's option page. For `ci-post-deploy`, the session that merged the
PR downloads the run's videos and sends them in chat. For `session`, record and send
the videos once the deploy finishes.

### 6. When a recording fails

The video stops at the failing step, and the run log names it. If the script is
wrong (a label changed, a timing assumption), fix the script in a follow-up PR. If
the app is wrong, tell the human what the video shows: it's a bug in what shipped.
Never weaken an assertion to get a video.

## Verification

The skill is working if:

- Every phase PR that changes the UI adds or changes a `*.walk.ts` file, or says
  `No walkthrough: <reason>`.
- After each such deploy, the human gets the phase's videos without asking.
- No script signs in, reads a credential or starts the app itself.
- No video shows a secret unmasked.
