// This project's walkthrough setup: which options of the bamboo `walkthrough` skill it uses.
// Pick one target and one sign-in; each is a module in target/ or sign-in/ (see the skill's options/).
import type { WalkthroughSetup } from './core/walkthrough';
import { none } from './sign-in/none';
import { deployed } from './target/deployed';

export const setup: WalkthroughSetup = {
  target: deployed('APP_URL'),
  signIn: none,
};
