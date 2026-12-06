// The walkthrough core, copied unchanged from the bamboo `walkthrough` skill's templates. It is the
// fixed part: the interfaces a project's modules implement, and the one fixture every walkthrough
// script uses. A script gets a signed-in `page` and `walk` (captions, masks, pauses) and never
// knows how it signed in or where the app runs: that is the project's setup (walkthrough.setup.ts),
// built from swappable modules (sign-in/, target/). Change this file in bamboo, not here.
import { test as base, type BrowserContext } from '@playwright/test';

/** Gets a browser context signed in to the app at `baseURL`, before any page opens. */
export interface SignIn {
  readonly name: string;
  signIn(context: BrowserContext, baseURL: string): Promise<void>;
}

/** Where the app runs: an already-deployed URL, or a build this run starts and stops. */
export interface Target {
  readonly name: string;
  start(): Promise<RunningTarget>;
}

export interface RunningTarget {
  readonly baseURL: string;
  stop(): Promise<void>;
}

/** A project's choice of modules. Trigger and delivery are not code: see the skill's options. */
export interface WalkthroughSetup {
  readonly target: Target;
  readonly signIn: SignIn;
}

/** Set by global setup from the started target; read by the fixture. */
export const BASE_URL_ENV = 'WALKTHROUGH_BASE_URL';

/** What a walkthrough script uses besides `page`. */
export interface Walk {
  /** Shows `text` as the step's caption, held on screen long enough to read. */
  caption(text: string): Promise<void>;
  /** Blurs everything matching `selector` from now on, on this page and every later one. Call it before the value appears. */
  mask(selector: string): Promise<void>;
  /** Holds the current screen so the viewer can see the result of a step. */
  pause(ms?: number): Promise<void>;
}

const CAPTION_KEY = 'walkthrough:caption';
const MASKS_KEY = 'walkthrough:masks';
const CAPTION_HOLD_MS = 1800;
const PAUSE_MS = 1500;

export function requiredEnv(name: string): string {
  const value = process.env[name];
  if (value === undefined || value === '') throw new Error(`walkthrough: set ${name}`);
  return value;
}

// Runs in the page before its own scripts, on every navigation: a caption bar, a visible cursor
// (recordings do not show the real one) with a ripple on click, and the blur rules for masks. The
// caption and masks live in sessionStorage so they survive navigation. An init script can run
// before the parser has made <html>, so it is built the moment the root exists: masks must be in
// place before the page's first paint, or a secret reaches the video.
function overlay(keys: { readonly caption: string; readonly masks: string }): void {
  const build = (root: Element) => {
    const style = document.createElement('style');
    style.id = 'walkthrough-style';
    style.textContent = [
      '#walkthrough-caption{position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:2147483647;',
      'max-width:80%;padding:10px 18px;border-radius:8px;background:rgba(17,17,17,.88);color:#fff;',
      'font:500 18px/1.4 system-ui,sans-serif;pointer-events:none;text-align:center}',
      '#walkthrough-caption:empty{display:none}',
      '#walkthrough-cursor{position:fixed;z-index:2147483647;width:18px;height:18px;margin:-9px 0 0 -9px;',
      'border-radius:50%;background:rgba(255,64,64,.55);border:2px solid #fff;pointer-events:none;',
      'transition:transform .15s;left:-50px;top:-50px}',
      '#walkthrough-cursor.down{transform:scale(1.8)}',
    ].join('');
    const masks = document.createElement('style');
    masks.id = 'walkthrough-masks';
    const caption = document.createElement('div');
    caption.id = 'walkthrough-caption';
    const cursor = document.createElement('div');
    cursor.id = 'walkthrough-cursor';
    root.append(style, masks, caption, cursor);
    const render = () => {
      caption.textContent = sessionStorage.getItem(keys.caption) ?? '';
      const selectors: unknown = JSON.parse(sessionStorage.getItem(keys.masks) ?? '[]');
      const list = Array.isArray(selectors) ? selectors.filter((s): s is string => typeof s === 'string') : [];
      masks.textContent = list.map((s) => `${s}{filter:blur(14px)!important}`).join('');
    };
    render();
    window.addEventListener('walkthrough:render', render);
    window.addEventListener('mousemove', (e) => {
      cursor.style.left = `${String(e.clientX)}px`;
      cursor.style.top = `${String(e.clientY)}px`;
    }, true);
    window.addEventListener('mousedown', () => {
      cursor.classList.add('down');
    }, true);
    window.addEventListener('mouseup', () => {
      cursor.classList.remove('down');
    }, true);
  };
  // DOM typings say the root is never null; at this point it can be.
  const rootOf = (): Element | null => document.documentElement;
  const rootNow = rootOf();
  if (rootNow !== null) {
    build(rootNow);
    return;
  }
  new MutationObserver((_, observer) => {
    const root = rootOf();
    if (root === null) return;
    observer.disconnect();
    build(root);
  }).observe(document, { childList: true });
}

/** The test every walkthrough script uses, signed in by `signIn`. */
export function walkthroughTest(signIn: SignIn) {
  return base.extend<{ walk: Walk }>({
    context: async ({ context, baseURL }, use) => {
      if (baseURL === undefined) throw new Error(`walkthrough: no baseURL; the global setup sets ${BASE_URL_ENV}`);
      await context.addInitScript(overlay, { caption: CAPTION_KEY, masks: MASKS_KEY });
      await signIn.signIn(context, baseURL);
      await use(context);
    },
    walk: async ({ page }, use) => {
      const state: { caption: string; masks: string[] } = { caption: '', masks: [] };
      // Each change is added as an init script, so it holds on every later navigation (the last one
      // added runs last and wins), and applied to the open page unless nothing is loaded yet.
      const apply = async () => {
        const values = { keys: { caption: CAPTION_KEY, masks: MASKS_KEY }, caption: state.caption, masks: JSON.stringify(state.masks) };
        const write = (v: typeof values) => {
          sessionStorage.setItem(v.keys.caption, v.caption);
          sessionStorage.setItem(v.keys.masks, v.masks);
          window.dispatchEvent(new Event('walkthrough:render'));
        };
        await page.addInitScript(write, values);
        if (page.url() !== 'about:blank') await page.evaluate(write, values);
      };
      await use({
        caption: async (text) => {
          state.caption = text;
          await apply();
          await page.waitForTimeout(CAPTION_HOLD_MS);
        },
        mask: async (selector) => {
          state.masks.push(selector);
          await apply();
        },
        pause: async (ms = PAUSE_MS) => {
          await page.waitForTimeout(ms);
        },
      });
    },
  });
}
