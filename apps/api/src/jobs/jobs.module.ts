import { Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { BookingsModule } from '../bookings/bookings.module.js';
import { PaymentsModule } from '../payments/payments.module.js';
import { TripsModule } from '../trips/trips.module.js';
import { HoldsJob } from './holds.job.js';
import { PaymentsJob } from './payments.job.js';
import { TripsJob } from './trips.job.js';

/** Work that runs in the background. */
@Module({
  imports: [
    ScheduleModule.forRoot(),
    TripsModule,
    BookingsModule,
    PaymentsModule,
  ],
  providers: [TripsJob, HoldsJob, PaymentsJob],
})
export class JobsModule {}
