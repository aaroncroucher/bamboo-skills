# Target: `local`

Module: `templates/target/local.ts`. The run starts the app with a shell command,
waits until a URL answers, and stops it at the end. For builds that aren't deployed
anywhere, for recording in this session, or for CI without a deploy.

```ts
target: local({
  command: 'npm start',                // run with sh -c from where Playwright runs
  baseURL: 'http://localhost:8080',
  readyPath: '/health',                // answers 2xx once ready; default /
  timeoutMs: 120_000,
}),
```

Whatever the app needs (a database, config) must already be up, or be started by the
command. Pair it with a sign-in that works locally (`none`, or a fake or emulated
identity provider the app supports).
