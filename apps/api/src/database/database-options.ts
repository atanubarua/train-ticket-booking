import { Logger } from '@nestjs/common';
import type { PostgresDataSourceOptions } from 'typeorm/driver/postgres/PostgresDataSourceOptions.js';
import type { Env } from '../config/env.js';
import { migrations } from './migrations/index.js';
import { SnakeCaseNamingStrategy } from './naming-strategy.js';

const logger = new Logger('Postgres');

/** Used by the API, the migration commands and the tests. */
export function databaseOptions(env: Env): PostgresDataSourceOptions {
  return {
    type: 'postgres',
    host: env.POSTGRES_HOST,
    port: env.POSTGRES_PORT,
    username: env.POSTGRES_USER,
    password: env.POSTGRES_PASSWORD,
    database: env.POSTGRES_DB,
    connectTimeoutMS: 2000,
    // By default TypeORM hides the loss of an idle connection.
    poolErrorHandler: (error: Error) => logger.warn(error.message),
    migrations,
    namingStrategy: new SnakeCaseNamingStrategy(),
    // TypeORM would drop every rule written in raw SQL, so it never changes
    // the schema by itself. All changes are hand-written migrations.
    synchronize: false,
  };
}
