import type { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateSeatReservations1798900100000 implements MigrationInterface {
  name = 'CreateSeatReservations1798900100000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TYPE reservation_status AS ENUM
        ('held', 'confirmed', 'cancelled', 'expired')
    `);
    // A journey uses the seat from from_seq up to, but not including, to_seq.
    await queryRunner.query(`
      CREATE TABLE seat_reservations (
        id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        trip_id integer NOT NULL,
        seat_id integer NOT NULL,
        from_seq integer NOT NULL,
        to_seq integer NOT NULL,
        status reservation_status NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT journey_goes_forward CHECK (from_seq < to_seq)
      )
    `);
    await queryRunner.query(`
      ALTER TABLE seat_reservations
        ADD CONSTRAINT no_overlapping_journeys
        EXCLUDE USING gist (
          trip_id WITH =,
          seat_id WITH =,
          int4range(from_seq, to_seq) WITH &&
        )
        WHERE (status IN ('held', 'confirmed'))
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE seat_reservations');
    await queryRunner.query('DROP TYPE reservation_status');
  }
}
