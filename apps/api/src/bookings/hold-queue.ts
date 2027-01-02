import { Injectable, Logger, type OnApplicationShutdown } from '@nestjs/common';
import { Queue } from 'bullmq';
import { Env } from '../config/env.js';
import { closeSoon } from '../redis/close-soon.js';

export const HOLD_QUEUE = 'expire-holds';

export interface HoldJob {
  bookingId: string;
}

/** Plans one job for each hold, which runs when the hold ends. */
@Injectable()
export class HoldQueue implements OnApplicationShutdown {
  private readonly logger = new Logger(HoldQueue.name);
  readonly queue: Queue<HoldJob>;

  constructor(env: Env) {
    this.queue = new Queue(HOLD_QUEUE, {
      connection: {
        host: env.REDIS_HOST,
        port: env.REDIS_PORT,
        db: env.REDIS_DB,
        connectTimeout: 2000,
      },
      defaultJobOptions: {
        attempts: 5,
        backoff: { type: 'exponential', delay: 1000 },
        removeOnComplete: true,
        removeOnFail: true,
      },
    });
    this.queue.on('error', (error) => this.logger.warn(error.message));
  }

  /**
   * Waits while Redis is down, so do not make a user wait for this. It never
   * fails: the clean-up finds the hold if its job is lost.
   */
  async plan(bookingId: string, holdExpiresAt: Date): Promise<void> {
    // A little late, because the clock of the database decides.
    const delay = Math.max(0, holdExpiresAt.getTime() - Date.now()) + 2000;
    try {
      await this.queue.add(
        'expire',
        { bookingId },
        { jobId: bookingId, delay },
      );
    } catch (error) {
      this.logger.warn(`No job for hold ${bookingId}: ${String(error)}`);
    }
  }

  async onApplicationShutdown(): Promise<void> {
    await closeSoon(this.queue);
  }
}
