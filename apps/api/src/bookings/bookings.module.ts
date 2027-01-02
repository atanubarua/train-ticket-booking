import { Module } from '@nestjs/common';
import { TripsModule } from '../trips/trips.module.js';
import { BookingsController } from './bookings.controller.js';
import { BookingsService } from './bookings.service.js';
import { HoldQueue } from './hold-queue.js';

@Module({
  imports: [TripsModule],
  controllers: [BookingsController],
  providers: [BookingsService, HoldQueue],
  exports: [BookingsService],
})
export class BookingsModule {}
