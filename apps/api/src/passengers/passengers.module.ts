import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PassengersController } from './passengers.controller.js';
import { PassengersService } from './passengers.service.js';
import { SavedPassenger } from './saved-passenger.entity.js';

@Module({
  imports: [TypeOrmModule.forFeature([SavedPassenger])],
  controllers: [PassengersController],
  providers: [PassengersService],
})
export class PassengersModule {}
