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

Nothing after the merge: the comment reaches the human on the PR. If the PR
subscription is still active when the comment arrives, tell the human in one line
that the videos are on the PR.
