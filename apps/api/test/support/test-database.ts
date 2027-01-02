import { ConfigService } from '@nestjs/config';
import pg from 'pg';
import { DataSource } from 'typeorm';
import { databaseOptions } from '../../src/database/database-options.js';

/** Creates an empty database. Refuses any name that is not for tests. */
export async function createEmptyDatabase(name: string): Promise<void> {
  await onServer(name, `DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`);
  await onServer(name, `CREATE DATABASE "${name}"`);
}

export async function dropDatabase(name: string): Promise<void> {
  await onServer(name, `DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`);
}

/** The normal connection options, pointed at another database. */
export function optionsFor(database: string) {
  return { ...databaseOptions(new ConfigService()), database };
}

export async function connect(
  database: string,
  overrides: Partial<ReturnType<typeof optionsFor>> = {},
): Promise<DataSource> {
  return new DataSource({ ...optionsFor(database), ...overrides }).initialize();
}

async function onServer(name: string, sql: string): Promise<void> {
  if (!/^\w+_test(_\w+)?$/.test(name)) {
    throw new Error(`"${name}" is not a test database`);
  }
  const { host, port, username, password } = optionsFor(name);
  const client = new pg.Client({
    host,
    port,
    user: username,
    password: password as string,
    database: 'postgres',
  });
  await client.connect();
  try {
    await client.query(sql);
  } finally {
    await client.end();
  }
}
