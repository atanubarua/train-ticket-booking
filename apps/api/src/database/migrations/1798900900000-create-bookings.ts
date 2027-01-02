import type { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateBookings1798900900000 implements MigrationInterface {
  name = 'CreateBookings1798900900000';

  async up(queryRunner: QueryRunner): Promise<void> {
    // One booking has 1 or more seats for the same journey. Its status and the
    // status of its seats always change together.
    await queryRunner.query(`
      CREATE TABLE bookings (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id uuid NOT NULL REFERENCES users,
        trip_id integer NOT NULL,
        from_seq integer NOT NULL,
        to_seq integer NOT NULL,
        status reservation_status NOT NULL,
        total_paisa integer NOT NULL CHECK (total_paisa > 0),
        hold_expires_at timestamptz NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        FOREIGN KEY (trip_id, from_seq) REFERENCES trip_stops,
        FOREIGN KEY (trip_id, to_seq) REFERENCES trip_stops,
        CHECK (from_seq < to_seq)
      )
    `);
    await queryRunner.query(
      'CREATE INDEX ON bookings (user_id, created_at DESC)',
    );
    await queryRunner.query('CREATE INDEX ON bookings (trip_id)');
    await queryRunner.query(`
      CREATE INDEX bookings_held ON bookings (hold_expires_at)
        WHERE status = 'held'
    `);
    await queryRunner.query(`
      ALTER TABLE seat_reservations
        ADD COLUMN booking_id uuid NOT NULL REFERENCES bookings,
        ADD COLUMN passenger_name text NOT NULL
    `);
    await queryRunner.query('CREATE INDEX ON seat_reservations (booking_id)');
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE seat_reservations
        DROP COLUMN booking_id, DROP COLUMN passenger_name
    `);
    await queryRunner.query('DROP TABLE bookings');
  }
}
