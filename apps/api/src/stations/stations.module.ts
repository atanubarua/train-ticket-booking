import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Station } from './station.entity.js';
import {
  AdminStationsController,
  StationsController,
} from './stations.controller.js';
import { StationsService } from './stations.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([Station])],
  controllers: [StationsController, AdminStationsController],
  providers: [StationsService],
  exports: [StationsService],
})
export class StationsModule {}
