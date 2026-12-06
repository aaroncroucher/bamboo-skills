// The test every walkthrough script imports: `import { test, expect } from './fixture'`.
import { walkthroughTest } from './core/walkthrough';
import { setup } from './walkthrough.setup';

export const test = walkthroughTest(setup.signIn);
export { expect } from '@playwright/test';
