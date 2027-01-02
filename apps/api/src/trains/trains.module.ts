import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Coach, Seat, Train } from './train.entity.js';
import { AdminTrainsController } from './trains.controller.js';
import { TrainsService } from './trains.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([Train, Coach, Seat])],
  controllers: [AdminTrainsController],
  providers: [TrainsService],
  exports: [TrainsService],
})
export class TrainsModule {}
