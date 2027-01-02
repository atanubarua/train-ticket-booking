import { Redis } from 'ioredis';
import { connect, createEmptyDatabase } from './test-database.js';

/** Starts every test run with an empty, fully migrated test database. */
export default async function setup(): Promise<void> {
  const name = process.env.POSTGRES_DB!;
  await createEmptyDatabase(name);
  const dataSource = await connect(name);
  await dataSource.runMigrations();
  await dataSource.destroy();

  const redis = new Redis({
    host: process.env.REDIS_HOST,
    port: Number(process.env.REDIS_PORT),
    db: Number(process.env.REDIS_DB),
  });
  await redis.flushdb();
  await redis.quit();
}
