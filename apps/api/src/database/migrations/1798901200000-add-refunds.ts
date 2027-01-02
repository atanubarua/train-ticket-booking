import type { MigrationInterface, QueryRunner } from 'typeorm';

export class AddRefunds1798901200000 implements MigrationInterface {
  name = 'AddRefunds1798901200000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE payments
        DROP CONSTRAINT payments_status_check,
        ADD CONSTRAINT payments_status_check CHECK (status IN
          ('pending', 'succeeded', 'failed', 'refund_due', 'refunded')),
        ADD COLUMN checked_at timestamptz NOT NULL DEFAULT now()
    `);
    // The payments that still need something from the provider.
    await queryRunner.query(`
      CREATE INDEX payments_open ON payments (checked_at)
        WHERE status IN ('pending', 'refund_due')
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP INDEX payments_open');
    await queryRunner.query(`
      ALTER TABLE payments
        DROP COLUMN checked_at,
        DROP CONSTRAINT payments_status_check,
        ADD CONSTRAINT payments_status_check
          CHECK (status IN ('pending', 'succeeded', 'failed'))
    `);
  }
}
