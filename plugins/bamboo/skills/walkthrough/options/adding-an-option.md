# Adding an option

Each option is one module (sign-in, target) or one workflow template (trigger), plus
one page here. Scripts and `core/` don't change.

1. **Module.** In `templates/sign-in/<name>.ts` or `templates/target/<name>.ts`,
   export a function returning a `SignIn` or a `Target` from `../core/walkthrough`.
   Read every credential from the environment when signing in, never at import, and
   parse any provider's response at the boundary. Throw errors that name the cause
   and never a credential.
2. **Page.** `options/<part>-<name>.md`: when to use it, what the human sets up once,
   the values it reads, and its risks.
3. **Table.** Add a row to the options table in `SKILL.md`.
4. **Prove it** in the first project that uses it, with that project's baseline
   walkthrough.

## Sketch: Cognito sign-in

A user-pool user with a password, for apps that keep Cognito tokens in cookies or
storage:

- `InitiateAuth` with `USER_PASSWORD_AUTH` (or `ADMIN_USER_PASSWORD_AUTH` with
  IAM credentials) returns the ID, access and refresh tokens.
- Put them where the app's client looks for them: `context.addCookies` for a
  server-side session, or `context.addInitScript` writing them into `localStorage`
  under the keys the Amplify or Cognito client reads, before the app loads.
- Read the pool and client ids, and the user's credentials, from the environment.

## Sketch: a staging target

`deployed('STAGING_URL')` already covers a deployed staging app. Pair it with the
staging identity provider's sign-in values.
