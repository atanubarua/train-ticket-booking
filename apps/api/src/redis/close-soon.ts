import { setTimeout as wait } from 'node:timers/promises';

const LIMIT_MS = 3000;

/**
 * Closes a BullMQ queue or worker. It normally finishes its work first, but
 * when Redis is down it would wait forever, and the app could not stop.
 */
export async function closeSoon(
  target: { close(): Promise<void>; disconnect(): Promise<void> } | undefined,
  limit = LIMIT_MS,
): Promise<void> {
  if (!target) return;
  const timer = new AbortController();
  const closed = target.close().then(() => true);
  const late = wait(limit, false, { signal: timer.signal }).catch(() => true);
  try {
    if (!(await Promise.race([closed, late]))) {
      closed.catch(() => {});
      await Promise.race([target.disconnect(), wait(1000)]);
    }
  } finally {
    timer.abort();
  }
}
