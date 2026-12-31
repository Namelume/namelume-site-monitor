import type { Network } from './types.ts';

const PAUSE_MS = 3_000;

/** Tries once more after a short pause, because many connection problems last only a moment. */
export async function tryTwice<T>(network: Network, action: () => Promise<T>): Promise<T> {
  try {
    return await action();
  } catch {
    await network.sleep(PAUSE_MS);
    return action();
  }
}
