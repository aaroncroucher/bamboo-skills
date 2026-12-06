// The overlay must be in place on every page from the first paint, because masks are what keep
// secrets out of videos posted to PRs; and a session cookie set by sign-in must be replaced, not
// shadowed, when the app refreshes it.
import { createServer, type Server } from 'node:http';
import { expect } from '@playwright/test';
import { walkthroughTest, type SignIn } from '../core/walkthrough';
import { setSessionCookie } from '../sign-in/workos-password';

const PORT = 47_831;
const BASE = `http://walkthrough.test:${String(PORT)}`;
// A page whose secret is in the first bytes the parser sees, before any of the overlay could be
// added late.
const page = (title: string) =>
  `<!doctype html><html><head><title>${title}</title></head><body><p>Key: <code class="secret">not-a-real-secret</code></p>` +
  `<a href="/next">Next</a></body></html>`;

let server: Server;
const signIn: SignIn = {
  name: 'selftest',
  signIn: (context, baseURL) => setSessionCookie(context, baseURL, 'sess', 'stale'),
};
const test = walkthroughTest(signIn);
test.use({ baseURL: BASE });

test.beforeAll(async () => {
  server = createServer((req, res) => {
    if (req.url === '/refresh') {
      // The app rotating the session, as a server-side session middleware does: a host-only cookie.
      res.setHeader('set-cookie', 'sess=fresh; Path=/; HttpOnly; SameSite=Lax');
      res.end('refreshed');
    } else if (req.url === '/cookies') {
      res.end(req.headers.cookie ?? '');
    } else {
      res.setHeader('content-type', 'text/html');
      res.end(page(req.url ?? '/'));
    }
  });
  await new Promise<void>((resolve) => server.listen(PORT, resolve));
});

test.afterAll(async () => {
  await new Promise((resolve) => server.close(resolve));
});

const blurred = (locator: import('@playwright/test').Locator) =>
  locator.evaluate((el) => getComputedStyle(el).filter);

test('a mask set before navigating blurs the secret on every page, and the caption shows', async ({ page: tab, walk }) => {
  await walk.mask('.secret');
  await walk.caption('Step one');
  await tab.goto('/');
  await expect.poll(() => blurred(tab.locator('.secret'))).toContain('blur');
  await expect(tab.locator('#walkthrough-caption')).toHaveText('Step one');
  await expect(tab.locator('#walkthrough-cursor')).toHaveCount(1);

  await tab.getByRole('link', { name: 'Next' }).click();
  await expect(tab).toHaveURL(/\/next$/);
  await expect.poll(() => blurred(tab.locator('.secret'))).toContain('blur');
  await expect(tab.locator('#walkthrough-caption')).toHaveText('Step one');
});

test('the mask is applied before the page first paints', async ({ page: tab, walk }) => {
  await walk.mask('.secret');
  // Record the filter the moment the element is first in the DOM, before any later script.
  await tab.addInitScript(() => {
    new MutationObserver((_, observer) => {
      const el = document.querySelector('.secret');
      if (el !== null) {
        observer.disconnect();
        sessionStorage.setItem('first-filter', getComputedStyle(el).filter);
      }
    }).observe(document, { childList: true, subtree: true });
  });
  await tab.goto('/');
  expect(await tab.evaluate(() => sessionStorage.getItem('first-filter'))).toContain('blur');
});

test('a session cookie the app refreshes is replaced, not sent alongside the stale one', async ({ page: tab }) => {
  await tab.goto('/cookies');
  await expect(tab.locator('body')).toHaveText('sess=stale');
  await tab.goto('/refresh');
  await tab.goto('/cookies');
  await expect(tab.locator('body')).toHaveText('sess=fresh');
});
