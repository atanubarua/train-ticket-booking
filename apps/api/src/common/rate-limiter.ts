import { Inject, Injectable, Logger } from '@nestjs/common';
import { Redis } from 'ioredis';
import { REDIS_CLIENT } from '../redis/redis.module.js';
import { AppError } from './app-error.js';

export class TooManyRequests extends AppError {
  constructor(readonly retryAfterSeconds: number) {
    super(
      429,
      'TOO_MANY_REQUESTS',
      `Too many attempts. Try again in ${retryAfterSeconds} seconds.`,
    );
  }
}

/** Counts actions in Redis, so a limit covers every instance of the API. */
@Injectable()
export class RateLimiter {
  private readonly logger = new Logger(RateLimiter.name);

  constructor(@Inject(REDIS_CLIENT) private readonly redis: Redis) {}

  /** Counts one action, and throws if there were more than `limit` in the window. */
  async hit(key: string, limit: number, windowSeconds: number): Promise<void> {
    let count: number;
    let secondsLeft: number;
    try {
      const name = redisKey(key);
      const results = await this.redis
        .multi()
        .incr(name)
        .expire(name, windowSeconds, 'NX')
        .ttl(name)
        .exec();
      [count, , secondsLeft] = (results ?? []).map(([error, value]) => {
        if (error) throw error;
        return value as number;
      });
    } catch (error) {
      // People can still use the site while Redis is down.
      this.logger.warn(`Limits are off: ${String(error)}`);
      return;
    }
    if (count > limit) throw new TooManyRequests(Math.max(secondsLeft, 1));
  }

  async reset(key: string): Promise<void> {
    await this.redis.del(redisKey(key)).catch((error: unknown) => {
      this.logger.warn(`Could not reset a limit: ${String(error)}`);
    });
  }
}

const redisKey = (key: string) => `limit:${key}`;
