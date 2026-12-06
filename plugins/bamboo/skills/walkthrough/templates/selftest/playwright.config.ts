// The walkthrough core's own tests: real Chromium against a local server, no app and no sign-in.
//   npx playwright test -c e2e/walkthroughs/selftest/playwright.config.ts
import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: '.',
  testMatch: '*.selftest.ts',
  workers: 1,
  retries: 0,
  reporter: 'list',
  outputDir: 'test-results',
  // A real hostname, so cookies behave as on a deployed app (localhost is special).
  use: { launchOptions: { args: ['--host-resolver-rules=MAP walkthrough.test 127.0.0.1'] } },
});
