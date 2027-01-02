import {
  Controller,
  Get,
  Inject,
  Logger,
  Res,
  ServiceUnavailableException,
} from '@nestjs/common';
import {
  HealthCheck,
  HealthCheckService,
  HealthIndicatorService,
} from '@nestjs/terminus';
import type { Response } from 'express';
import { Redis } from 'ioredis';
import pg from 'pg';
import { Public } from '../auth/access.js';
import { POSTGRES_POOL } from '../database/database.module.js';
import { REDIS_CLIENT } from '../redis/redis.module.js';

const POSTGRES_PING = { text: 'SELECT 1', query_timeout: 2000 };

@Public()
@Controller('health')
export class HealthController {
  private readonly logger = new Logger(HealthController.name);

  constructor(
    private readonly health: HealthCheckService,
    private readonly indicators: HealthIndicatorService,
    @Inject(POSTGRES_POOL) private readonly pool: pg.Pool,
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
  ) {}

  @Get()
  @HealthCheck()
  async check(@Res({ passthrough: true }) response: Response) {
    try {
      return await this.health.check([
        () => this.ping('postgres', () => this.pool.query(POSTGRES_PING)),
        () => this.ping('redis', () => this.redis.ping()),
      ]);
    } catch (error) {
      if (!(error instanceof ServiceUnavailableException)) throw error;
      // Monitoring tools need the state of each service, not the error format.
      response.status(error.getStatus());
      return error.getResponse();
    }
  }

  private async ping(name: string, run: () => Promise<unknown>) {
    const indicator = this.indicators.check(name);
    try {
      await run();
      return indicator.up();
    } catch (error) {
      // The reason goes to the logs only, because this endpoint is public.
      this.logger.warn(`${name} check failed: ${String(error)}`);
      return indicator.down();
    }
  }
}
