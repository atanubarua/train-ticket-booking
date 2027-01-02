import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Lets one exclusion constraint combine `=` on ids with `&&` on ranges. */
export class EnableBtreeGist1798900000000 implements MigrationInterface {
  name = 'EnableBtreeGist1798900000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('CREATE EXTENSION IF NOT EXISTS btree_gist');
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP EXTENSION btree_gist');
  }
}
