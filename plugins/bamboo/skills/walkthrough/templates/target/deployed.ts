// Target option `deployed`, from the bamboo `walkthrough` skill: an app that is already running at
// a URL, such as production after a deploy. Nothing to start or stop.
import { requiredEnv, type Target } from '../core/walkthrough';

/** The app at the URL in `urlEnv`, read when the run starts. */
export function deployed(urlEnv: string): Target {
  return {
    name: 'deployed',
    start() {
      const baseURL = new URL(requiredEnv(urlEnv)).origin;
      return Promise.resolve({ baseURL, stop: () => Promise.resolve() });
    },
  };
}
