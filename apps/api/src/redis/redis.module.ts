import {
  Global,
  Inject,
  Logger,
  Module,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { Redis } from 'ioredis';
import { Env } from '../config/env.js';

export const REDIS_CLIENT = Symbol('REDIS_CLIENT');

@Global()
@Module({
  providers: [
    {
      provide: REDIS_CLIENT,
      inject: [Env],
      useFactory: (env: Env) => {
        const logger = new Logger('Redis');
        const redis = new Redis({
          host: env.REDIS_HOST,
          port: env.REDIS_PORT,
          db: env.REDIS_DB,
          connectTimeout: 2000,
          commandTimeout: 2000,
          // Drops a connection that stops answering, so the client can reconnect.
          socketTimeout: 3000,
          maxRetriesPerRequest: 1,
        });
        redis.on('error', (error) => logger.warn(error.message));
        return redis;
      },
    },
  ],
  exports: [REDIS_CLIENT],
})
export class RedisModule implements OnApplicationShutdown {
  constructor(@Inject(REDIS_CLIENT) private readonly redis: Redis) {}

  onApplicationShutdown(): void {
    this.redis.disconnect();
  }
}
