import {
  Global,
  Inject,
  Logger,
  Module,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import pg from 'pg';
import { getPort } from '../config/get-port.js';

export const POSTGRES_POOL = Symbol('POSTGRES_POOL');

@Global()
@Module({
  providers: [
    {
      provide: POSTGRES_POOL,
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const logger = new Logger('Postgres');
        const pool = new pg.Pool({
          host: config.getOrThrow<string>('POSTGRES_HOST'),
          port: getPort(config, 'POSTGRES_PORT'),
          user: config.getOrThrow<string>('POSTGRES_USER'),
          password: config.getOrThrow<string>('POSTGRES_PASSWORD'),
          database: config.getOrThrow<string>('POSTGRES_DB'),
          connectionTimeoutMillis: 2000,
        });
        // Without a listener, losing an idle connection would stop the app.
        pool.on('error', (error) => logger.warn(error.message));
        return pool;
      },
    },
  ],
  exports: [POSTGRES_POOL],
})
export class PostgresModule implements OnApplicationShutdown {
  constructor(@Inject(POSTGRES_POOL) private readonly pool: pg.Pool) {}

  async onApplicationShutdown(): Promise<void> {
    await this.pool.end();
  }
}
