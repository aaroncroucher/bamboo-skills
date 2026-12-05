# Target: `deployed`

Module: `templates/target/deployed.ts`. The app is already running at a URL, such as
production after a deploy. Nothing is started or stopped.

```ts
target: deployed('APP_URL'), // the name of the variable that holds the URL
```

Use the exact host the app's sign-in expects: cookies are set for that host, so a
second URL for the same service may not be signed in.
