import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Trip, TripStop } from './trip.entity.js';
import { JourneysService } from './journeys.service.js';
import { TripsController } from './trips.controller.js';
import { TripsService } from './trips.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([Trip, TripStop])],
  controllers: [TripsController],
  providers: [TripsService, JourneysService],
  exports: [TripsService, JourneysService],
})
export class TripsModule {}
