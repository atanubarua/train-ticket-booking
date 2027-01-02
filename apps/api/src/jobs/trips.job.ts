import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
} from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { TripsService } from '../trips/trips.service.js';

/**
 * Creates trips when the app starts, and then every hour. Only the first run of
 * a day has much to do. The others repair a failed run and add new trains.
 */
@Injectable()
export class TripsJob implements OnApplicationBootstrap {
  private readonly logger = new Logger(TripsJob.name);

  constructor(private readonly trips: TripsService) {}

  async onApplicationBootstrap(): Promise<void> {
    await this.run();
  }

  @Cron(CronExpression.EVERY_HOUR)
  async run(): Promise<void> {
    try {
      const count = await this.trips.createUpcoming();
      if (count > 0) this.logger.log(`Created ${count} trips`);
    } catch (error) {
      // The API still works with the trips it has.
      this.logger.error('Could not create trips', error);
    }
  }
}
