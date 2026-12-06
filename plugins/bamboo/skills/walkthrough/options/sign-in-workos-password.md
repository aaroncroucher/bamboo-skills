# Sign-in: `workos-password`

Module: `templates/sign-in/workos-password.ts`. For an app on WorkOS AuthKit that
keeps the signed-in user in a sealed-session cookie (the server-side AuthKit SDKs).
Needs `@workos-inc/node` and `zod` in the app's dependencies.

## Why it works this way

WorkOS's hosted sign-in page runs a bot check (Radar) that stops automated browsers,
and WorkOS's testing guidance is never to automate it. Instead the module signs a
dedicated user in through the API (`userManagement.authenticateWithPassword`),
seals the session with **the app's own cookie password**, and sets the cookie the
app's callback would set. To the app it's an ordinary session.

Apps usually create their own account and workspace rows in the sign-in callback,
which this skips. So the user must have signed in once by hand, through the hosted
page, before the first recording.

## Setup

1. In the WorkOS environment the target uses, create a user with a password, email
   verified. Use it only for walkthroughs.
2. Sign in as it once by hand on the target, then sign out.
3. Make these available to the run, masked (the trigger's sign-in step):

   | Variable | Value |
   | --- | --- |
   | `WORKOS_API_KEY` | That environment's API key |
   | `WORKOS_CLIENT_ID` | Its client id |
   | `WORKOS_COOKIE_PASSWORD` | The app's cookie password: the one it seals sessions with |
   | `WALKTHROUGH_EMAIL`, `WALKTHROUGH_PASSWORD` | The user's |

   Other names: pass `env: { apiKey: 'MY_NAME', … }`.
4. In `walkthrough.setup.ts`: `signIn: workosPassword({ cookieName: '<the app's session cookie>' })`.

## Risks to tell the human

- The API key and cookie password are production secrets when the target is
  production. Keep them in a secret store and read them at run time with an identity
  that can read only those. Never store them as CI secrets if a store is available.
- If Radar starts challenging API sign-ins, recordings fail with "WorkOS refused the
  password sign-in". Revisit the option (a staging WorkOS environment, or the
  emulator with a `local` target).
