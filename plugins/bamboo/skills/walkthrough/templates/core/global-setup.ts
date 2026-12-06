// Starts the project's target once per run and hands its URL to the tests. Copied unchanged from
// the bamboo `walkthrough` skill's templates.
import { BASE_URL_ENV } from './walkthrough';
import { setup } from '../walkthrough.setup';

export default async function globalSetup(): Promise<() => Promise<void>> {
  const running = await setup.target.start();
  process.env[BASE_URL_ENV] = running.baseURL;
  return () => running.stop();
}
