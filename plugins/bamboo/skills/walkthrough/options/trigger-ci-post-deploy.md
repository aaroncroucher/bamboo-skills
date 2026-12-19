# Trigger: `ci-post-deploy`

Template: `templates/trigger/ci-post-deploy.yml`, a GitHub Actions workflow. It runs
when the deploy workflow succeeds, records every walkthrough file added or changed
since the previous successful deploy, converts the recordings to mp4, uploads them as
an artifact (kept 30 days), and comments the link on the merged PR. A failed
walkthrough is delivered too, with its video stopping at the failing step. It never
fails or rolls back the deploy. Run by hand, it records the walkthroughs it's given,
or all of them.

No AI runs in it. It uses the repository's Actions minutes (a few minutes a phase).

## Setup

1. Copy the template to `.github/workflows/<app>-walkthrough.yml` and fill every
   `<...>`: the deploy workflow's name and file, the app's folder, the walkthroughs
   folder, the app URL, and the GitHub environment.
2. Replace the "Provide the sign-in" step with steps that put the sign-in option's
   values in the environment, masked with `::add-mask::`. Prefer reading them at run
   time from a secret store, through an identity that can read only them (for
   example OIDC to Google Secret Manager or AWS Secrets Manager), over CI secrets.
3. `workflow_run` workflows run from the default branch, so the first run is the
   deploy after the workflow merges.

## The agent's part

The human watches the videos in chat, so after merging a PR that adds or changes a
walkthrough file, the session that merged it delivers them:

1. Before stopping, schedule one check-in (`send_later`) for when the deploy and the
   walkthrough run should both be done: about 15 minutes, or the deploy's usual time
   plus five.
2. When it fires, find the walkthrough run for the merge commit
   (`gh api "repos/<owner>/<repo>/actions/runs?head_sha=<merge sha>"`). Still running,
   or the deploy still going: check again in 10 minutes, at most three times. Deploy
   failed: tell the human, and stop.
3. Download the run's video artifact into a new, empty scratch folder and unzip it:
   `gh api repos/<owner>/<repo>/actions/artifacts/<id>/zip > videos.zip`.
   GitHub serves artifact downloads from a storage host whose name changes between
   runs (`productionresultssa<N>.blob.core.windows.net`). If the session's network
   refuses that host, propose one environment change that adds that exact host and
   removes every such storage host added before (in Claude Code on the web,
   `update_environment` with `add_allowed_hosts` and `remove_allowed_hosts`), then
   retry the download once.
4. Send each mp4 with the session's file-sending tool, displayed inline, with one
   line saying what it shows and whether every step passed. A failed walkthrough's
   video is sent too: it stops at the failing step (step 6 of the skill).

If the videos can't be downloaded (the change is declined, or the artifact expired),
give the human the run's link instead.
