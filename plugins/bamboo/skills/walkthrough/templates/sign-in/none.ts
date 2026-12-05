// Sign-in option `none`, from the bamboo `walkthrough` skill: for apps, or pages, that need no account.
import type { SignIn } from '../core/walkthrough';

export const none: SignIn = { name: 'none', signIn: () => Promise.resolve() };
