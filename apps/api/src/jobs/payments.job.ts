import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { PaymentsService } from '../payments/payments.service.js';

/** Finds payments whose result never arrived, and refunds that did not work. */
@Injectable()
export class PaymentsJob {
  private readonly logger = new Logger(PaymentsJob.name);

  constructor(private readonly payments: PaymentsService) {}

  @Cron(CronExpression.EVERY_MINUTE)
  async checkOpen(): Promise<void> {
    try {
      await this.payments.checkOpen();
    } catch (error) {
      this.logger.error('Could not check open payments', error);
    }
  }
}
