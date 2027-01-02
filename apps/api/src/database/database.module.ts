import { Global, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import pg from 'pg';
import { DataSource } from 'typeorm';
import type { PostgresDriver } from 'typeorm/driver/postgres/PostgresDriver.js';
import { Env } from '../config/env.js';
import { databaseOptions } from './database-options.js';

export const POSTGRES_POOL = Symbol('POSTGRES_POOL');

@Global()
@Module({
  imports: [
    TypeOrmModule.forRootAsync({
      inject: [Env],
      useFactory: (env: Env) => ({
        ...databaseOptions(env),
        autoLoadEntities: true,
      }),
    }),
  ],
  providers: [
    {
      // TypeORM's own pool, for queries that need an option TypeORM does not have.
      provide: POSTGRES_POOL,
      inject: [DataSource],
      useFactory: (dataSource: DataSource) =>
        (dataSource.driver as PostgresDriver).master as pg.Pool,
    },
  ],
  exports: [POSTGRES_POOL],
})
export class DatabaseModule {}
