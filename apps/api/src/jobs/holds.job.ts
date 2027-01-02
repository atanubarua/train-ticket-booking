import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { Worker } from 'bullmq';
import { BookingsService } from '../bookings/bookings.service.js';
import { HOLD_QUEUE, type HoldJob } from '../bookings/hold-queue.js';
import { Env } from '../config/env.js';
import { closeSoon } from '../redis/close-soon.js';

/**
 * Puts unpaid seats back on sale. Each hold has its own job in Redis, and a
 * clean-up every minute finds the holds whose job was lost.
 */
@Injectable()
export class HoldsJob implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(HoldsJob.name);
  private worker?: Worker<HoldJob>;

  constructor(
    private readonly bookings: BookingsService,
    private readonly env: Env,
  ) {}

  onApplicationBootstrap(): void {
    this.worker = new Worker<HoldJob>(
      HOLD_QUEUE,
      async ({ data }) => {
        await this.bookings.expireHold(data.bookingId);
      },
      {
        connection: {
          host: this.env.REDIS_HOST,
          port: this.env.REDIS_PORT,
          db: this.env.REDIS_DB,
          // BullMQ needs this for workers: they wait until Redis is back.
          maxRetriesPerRequest: null,
        },
        concurrency: 5,
      },
    );
    this.worker.on('error', (error) => this.logger.warn(error.message));
  }

  /** Lets a running job finish while the database is still connected. */
  async onModuleDestroy(): Promise<void> {
    await closeSoon(this.worker);
  }

  @Cron(CronExpression.EVERY_MINUTE)
  async cleanUp(): Promise<void> {
    try {
      const count = await this.bookings.expireOverdueHolds();
      if (count > 0) this.logger.log(`Released ${count} overdue holds`);
    } catch (error) {
      this.logger.error('Could not release overdue holds', error);
    }
  }
}
