// Target option `local`, from the bamboo `walkthrough` skill: a build this run starts with a shell
// command, waits for until a URL answers, and stops when the run ends.
import { spawn } from 'node:child_process';
import type { Target } from '../core/walkthrough';

export interface LocalOptions {
  /** The command that serves the app, run with `sh -c` from the current directory. */
  readonly command: string;
  /** Where it serves the app. */
  readonly baseURL: string;
  /** A path that answers 2xx once it is ready. Default `/`. */
  readonly readyPath?: string;
  readonly timeoutMs?: number;
}

export function local(options: LocalOptions): Target {
  return {
    name: 'local',
    async start() {
      const child = spawn('sh', ['-c', options.command], { stdio: 'inherit', detached: true });
      const stop = () => {
        if (child.pid !== undefined && child.exitCode === null) process.kill(-child.pid, 'SIGTERM');
        return Promise.resolve();
      };
      const ready = new URL(options.readyPath ?? '/', options.baseURL);
      const deadline = Date.now() + (options.timeoutMs ?? 120_000);
      for (;;) {
        if (child.exitCode !== null) throw new Error(`walkthrough: \`${options.command}\` exited with ${String(child.exitCode)}`);
        try {
          if ((await fetch(ready)).ok) return { baseURL: new URL(options.baseURL).origin, stop };
        } catch {
          // Not listening yet.
        }
        if (Date.now() > deadline) {
          await stop();
          throw new Error(`walkthrough: ${ready.href} did not answer within the timeout`);
        }
        await new Promise((resolve) => setTimeout(resolve, 500));
      }
    },
  };
}
