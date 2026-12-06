# Sign-in: `none`

Module: `templates/sign-in/none.ts`. For apps, or walkthroughs, that need no account.
It does nothing; the fixture still adds captions, cursor and masks.

```ts
import { none } from './sign-in/none';
export const setup: WalkthroughSetup = { target: …, signIn: none };
```
