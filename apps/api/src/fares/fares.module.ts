import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Fare } from './fare.entity.js';
import { AdminFaresController } from './fares.controller.js';
import { FaresService } from './fares.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([Fare])],
  controllers: [AdminFaresController],
  providers: [FaresService],
  exports: [FaresService],
})
export class FaresModule {}
