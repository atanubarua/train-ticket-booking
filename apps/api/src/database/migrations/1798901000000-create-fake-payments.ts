import type { MigrationInterface, QueryRunner } from 'typeorm';

/** The records of the fake payment company. Our own payments are separate. */
export class CreateFakePayments1798901000000 implements MigrationInterface {
  name = 'CreateFakePayments1798901000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE fake_payments (
        id uuid PRIMARY KEY,
        amount_paisa integer NOT NULL,
        currency text NOT NULL,
        outcome text CHECK (outcome IN ('succeeded', 'failed')),
        settled_at timestamptz,
        refunded_at timestamptz,
        created_at timestamptz NOT NULL DEFAULT now()
      )
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE fake_payments');
  }
}
