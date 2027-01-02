import { Logger } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import type { PostgresDataSourceOptions } from 'typeorm/driver/postgres/PostgresDataSourceOptions.js';
import { getPort } from '../config/get-port.js';
import { migrations } from './migrations/index.js';

const logger = new Logger('Postgres');

/** Used by the API, the migration commands and the tests. */
export function databaseOptions(
  config: ConfigService,
): PostgresDataSourceOptions {
  return {
    type: 'postgres',
    host: config.getOrThrow<string>('POSTGRES_HOST'),
    port: getPort(config, 'POSTGRES_PORT'),
    username: config.getOrThrow<string>('POSTGRES_USER'),
    password: config.getOrThrow<string>('POSTGRES_PASSWORD'),
    database: config.getOrThrow<string>('POSTGRES_DB'),
    connectTimeoutMS: 2000,
    // By default TypeORM hides the loss of an idle connection.
    poolErrorHandler: (error: Error) => logger.warn(error.message),
    migrations,
    // TypeORM would drop every rule written in raw SQL, so it never changes
    // the schema by itself. All changes are hand-written migrations.
    synchronize: false,
  };
}
