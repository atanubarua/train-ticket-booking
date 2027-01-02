import { Module } from '@nestjs/common';
import { CommonModule } from './common/common.module.js';
import { EnvModule } from './config/env.module.js';
import { DatabaseModule } from './database/database.module.js';
import { HealthModule } from './health/health.module.js';
import { RedisModule } from './redis/redis.module.js';

@Module({
  imports: [EnvModule, CommonModule, DatabaseModule, RedisModule, HealthModule],
})
export class AppModule {}
