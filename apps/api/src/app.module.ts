import { Module } from '@nestjs/common';
import { AuthModule } from './auth/auth.module.js';
import { BookingsModule } from './bookings/bookings.module.js';
import { CommonModule } from './common/common.module.js';
import { EnvModule } from './config/env.module.js';
import { DatabaseModule } from './database/database.module.js';
import { FaresModule } from './fares/fares.module.js';
import { HealthModule } from './health/health.module.js';
import { PassengersModule } from './passengers/passengers.module.js';
import { PaymentsModule } from './payments/payments.module.js';
import { RedisModule } from './redis/redis.module.js';
import { RoutesModule } from './routes/routes.module.js';
import { StationsModule } from './stations/stations.module.js';
import { TrainsModule } from './trains/trains.module.js';
import { TripsModule } from './trips/trips.module.js';

@Module({
  imports: [
    EnvModule,
    CommonModule,
    DatabaseModule,
    RedisModule,
    HealthModule,
    AuthModule,
    PassengersModule,
    StationsModule,
    RoutesModule,
    TrainsModule,
    FaresModule,
    TripsModule,
    BookingsModule,
    PaymentsModule,
  ],
})
export class AppModule {}
