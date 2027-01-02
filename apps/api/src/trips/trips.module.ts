import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Trip, TripStop } from './trip.entity.js';
import { TripsService } from './trips.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([Trip, TripStop])],
  providers: [TripsService],
  exports: [TripsService],
})
export class TripsModule {}
