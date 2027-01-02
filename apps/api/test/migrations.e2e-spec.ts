import { readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import type { MigrationInterface, QueryRunner } from 'typeorm';
import { migrations } from '../src/database/migrations/index.js';
import {
  connect,
  createEmptyDatabase,
  dropDatabase,
} from './support/test-database.js';

const DATABASE = `${process.env.POSTGRES_DB}_migrations`;

class AddRule1700000000000 implements MigrationInterface {
  async up(queryRunner: QueryRunner) {
    await queryRunner.query('CREATE EXTENSION btree_gist');
    await queryRunner.query('CREATE TABLE sample (id int, span int4range)');
    await queryRunner.query(
      'ALTER TABLE sample ADD CONSTRAINT no_overlap EXCLUDE USING gist (id WITH =, span WITH &&)',
    );
  }
  async down() {}
}

class AddColumn1700000000001 implements MigrationInterface {
  async up(queryRunner: QueryRunner) {
    await queryRunner.query('ALTER TABLE sample ADD COLUMN note text');
  }
  async down() {}
}

describe('Migrations (e2e)', () => {
  beforeEach(() => createEmptyDatabase(DATABASE));
  afterAll(() => dropDatabase(DATABASE));

  it('lists every migration file, oldest first', () => {
    const files = readdirSync(
      resolve(import.meta.dirname, '../src/database/migrations'),
    )
      .filter((file) => file !== 'index.ts')
      .map((file) => file.split('-')[0])
      .sort();
    expect(migrations.map(({ name }) => name.slice(-13))).toEqual(files);
  });

  it('runs on an empty database, can be undone and can run again', async () => {
    const db = await connect(DATABASE);
    try {
      expect(await db.runMigrations()).toHaveLength(migrations.length);
      for (const _ of migrations) await db.undoLastMigration();
      const left = await db.query(
        `SELECT tablename FROM pg_tables WHERE schemaname = 'public'`,
      );
      expect(left).toEqual([{ tablename: 'migrations' }]);
      expect(await db.runMigrations()).toHaveLength(migrations.length);
    } finally {
      await db.destroy();
    }
  });

  it('keeps a raw SQL rule when a later migration runs', async () => {
    for (const list of [
      [AddRule1700000000000],
      [AddRule1700000000000, AddColumn1700000000001],
    ]) {
      const db = await connect(DATABASE, { migrations: list });
      await db.runMigrations();
      await db.destroy();
    }

    const db = await connect(DATABASE);
    try {
      await db.query(`INSERT INTO sample VALUES (1, '[1,5)')`);
      await expect(
        db.query(`INSERT INTO sample VALUES (1, '[2,3)')`),
      ).rejects.toMatchObject({ code: '23P01', constraint: 'no_overlap' });
    } finally {
      await db.destroy();
    }
  });
});
