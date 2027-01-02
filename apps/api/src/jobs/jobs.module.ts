import { Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { TripsModule } from '../trips/trips.module.js';
import { TripsJob } from './trips.job.js';

/** Work that runs in the background. */
@Module({
  imports: [ScheduleModule.forRoot(), TripsModule],
  providers: [TripsJob],
})
export class JobsModule {}
