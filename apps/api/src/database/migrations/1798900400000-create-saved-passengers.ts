import type { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateSavedPassengers1798900400000 implements MigrationInterface {
  name = 'CreateSavedPassengers1798900400000';

  async up(queryRunner: QueryRunner): Promise<void> {
    // Bookings keep their own copy of a name, so nothing refers to this table.
    await queryRunner.query(`
      CREATE TABLE saved_passengers (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
        name text NOT NULL,
        sample_id text NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT sample_id_is_made_up CHECK (sample_id LIKE 'DEMO-%')
      )
    `);
    await queryRunner.query('CREATE INDEX ON saved_passengers (user_id)');
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE saved_passengers');
  }
}
