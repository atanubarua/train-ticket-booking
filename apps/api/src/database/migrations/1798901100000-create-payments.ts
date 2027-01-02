import type { MigrationInterface, QueryRunner } from 'typeorm';

export class CreatePayments1798901100000 implements MigrationInterface {
  name = 'CreatePayments1798901100000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE payments (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        booking_id uuid NOT NULL REFERENCES bookings,
        status text NOT NULL DEFAULT 'pending'
          CHECK (status IN ('pending', 'succeeded', 'failed')),
        amount_paisa integer NOT NULL CHECK (amount_paisa > 0),
        currency text NOT NULL,
        checkout_url text,
        created_at timestamptz NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query('CREATE INDEX ON payments (booking_id)');
    // Whatever the code does, a booking cannot have two payments that take
    // money. Only a failed payment makes room for another one.
    await queryRunner.query(`
      CREATE UNIQUE INDEX one_active_payment ON payments (booking_id)
        WHERE status IN ('pending', 'succeeded')
    `);
    // Every Idempotency-Key that was used, and the payment it returned.
    await queryRunner.query(`
      CREATE TABLE payment_keys (
        user_id uuid NOT NULL REFERENCES users,
        key text NOT NULL,
        payment_id uuid NOT NULL REFERENCES payments,
        CONSTRAINT payment_keys_pkey PRIMARY KEY (user_id, key)
      )
    `);
    await queryRunner.query('CREATE INDEX ON payment_keys (payment_id)');
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE payment_keys');
    await queryRunner.query('DROP TABLE payments');
  }
}
