# Trigger: `session`

The Claude session that merged the PR records the walkthroughs in its own container
and sends the videos in chat. Needs no CI hook, so it suits projects without a
deploy workflow, local builds, and one-off recordings.

## The agent's part

1. Wait until what the target points at is running the merged commit: the deploy
   finished (check its workflow run once, then end the turn and come back when told,
   rather than polling), or, with a `local` target, nothing.
2. Make the sign-in option's values available in the environment. Never ask the
   human to paste a secret in chat: use the session's credential or secret tools,
   or have the human set them in the environment's settings.
3. From the app's folder:

   ```sh
   npx playwright test -c <walkthroughs folder>/playwright.config.ts <files>
   <walkthroughs folder>/to-mp4.sh
   ```

4. Send the mp4s from `<walkthroughs folder>/videos/` with the session's file-sending
   tool, one line saying what each shows and whether every step passed.

The browser must be installed in the container (`npx playwright install chromium`
where it isn't), and ffmpeg for the mp4s.
