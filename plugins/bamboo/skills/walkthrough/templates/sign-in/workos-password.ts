// Sign-in option `workos-password`, from the bamboo `walkthrough` skill. For an app on WorkOS
// AuthKit that keeps the signed-in user in a sealed-session cookie. It never drives the hosted
// sign-in page, whose bot check stops automated browsers by design; instead it signs a dedicated
// user in through the WorkOS API with a password, seals the session with the app's own cookie
// password, and sets the cookie the app's callback would have set. The user's account must already
// exist in the app (sign in as it once by hand), because apps usually create it in the callback.
// Every value is read from the environment when signing in, never at import.
import { WorkOS } from '@workos-inc/node';
import { z } from 'zod';
import { requiredEnv, type SignIn } from '../core/walkthrough';

export interface WorkosPasswordOptions {
  /** The app's session cookie name. */
  readonly cookieName: string;
  /** Environment variable names. Defaults: WORKOS_API_KEY, WORKOS_CLIENT_ID, WORKOS_COOKIE_PASSWORD, WALKTHROUGH_EMAIL, WALKTHROUGH_PASSWORD. */
  readonly env?: Partial<Record<'apiKey' | 'clientId' | 'cookiePassword' | 'email' | 'password', string>>;
}

const Authenticated = z.object({ sealedSession: z.string().min(1) });

export function workosPassword(options: WorkosPasswordOptions): SignIn {
  const env = {
    apiKey: 'WORKOS_API_KEY',
    clientId: 'WORKOS_CLIENT_ID',
    cookiePassword: 'WORKOS_COOKIE_PASSWORD',
    email: 'WALKTHROUGH_EMAIL',
    password: 'WALKTHROUGH_PASSWORD',
    ...options.env,
  };
  return {
    name: 'workos-password',
    async signIn(context, baseURL) {
      const clientId = requiredEnv(env.clientId);
      const workos = new WorkOS(requiredEnv(env.apiKey), { clientId });
      let response: unknown;
      try {
        response = await workos.userManagement.authenticateWithPassword({
          clientId,
          email: requiredEnv(env.email),
          password: requiredEnv(env.password),
          session: { sealSession: true, cookiePassword: requiredEnv(env.cookiePassword) },
        });
      } catch (error) {
        // WorkOS's message names the reason (wrong password, a Radar challenge, an unverified email)
        // and never the credentials.
        throw new Error('walkthrough: WorkOS refused the password sign-in', { cause: error });
      }
      const { sealedSession } = Authenticated.parse(response);
      const url = new URL(baseURL);
      await context.addCookies([
        {
          name: options.cookieName,
          value: sealedSession,
          domain: url.hostname,
          path: '/',
          httpOnly: true,
          secure: url.protocol === 'https:',
          sameSite: 'Lax',
        },
      ]);
    },
  };
}
