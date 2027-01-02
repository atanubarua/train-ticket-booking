import { isDeadlock } from './errors.js';

/**
 * Runs a transaction again if PostgreSQL stopped it to end a deadlock. Nothing
 * was saved in that case, so a new try is safe.
 */
export async function retryDeadlocks<T>(
  run: () => Promise<T>,
  tries = 4,
): Promise<T> {
  for (let left = tries - 1; ; left--) {
    try {
      return await run();
    } catch (error) {
      if (left === 0 || !isDeadlock(error)) throw error;
    }
  }
}
