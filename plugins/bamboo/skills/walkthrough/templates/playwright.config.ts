// Walkthroughs: recordings of a phase's key workflows on the running app, for the human to watch
// (the bamboo `walkthrough` skill). One test is one workflow and one video. Run the ones you name:
//   npx playwright test -c <walkthroughs folder>/playwright.config.ts phase-3
// then <walkthroughs folder>/to-mp4.sh to turn the recordings into mp4s in videos/.
import { defineConfig, devices } from '@playwright/test';
import { BASE_URL_ENV } from './core/walkthrough';

const size = { width: 1280, height: 800 };

export default defineConfig({
  testDir: '.',
  testMatch: '*.walk.ts',
  globalSetup: './core/global-setup.ts',
  // One at a time, in order: recordings share one user and one workspace.
  workers: 1,
  fullyParallel: false,
  retries: 0,
  timeout: 10 * 60_000,
  outputDir: 'test-results',
  reporter: 'list',
  use: {
    ...devices['Desktop Chrome'],
    baseURL: process.env[BASE_URL_ENV],
    viewport: size,
    video: { mode: 'on', size },
    // Slow enough to follow each click and keystroke.
    launchOptions: { slowMo: 250 },
    actionTimeout: 15_000,
  },
});
