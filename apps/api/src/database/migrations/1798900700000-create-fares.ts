import type { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateFares1798900700000 implements MigrationInterface {
  name = 'CreateFares1798900700000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE fares (
        route_id integer NOT NULL REFERENCES routes ON DELETE CASCADE,
        seat_class seat_class NOT NULL,
        full_fare_paisa integer NOT NULL,
        PRIMARY KEY (route_id, seat_class),
        CONSTRAINT fare_is_whole_taka
          CHECK (full_fare_paisa > 0 AND full_fare_paisa % 100 = 0)
      )
    `);
    // The price at the moment of sale. Later fare changes do not touch it.
    await queryRunner.query(`
      ALTER TABLE seat_reservations
        ADD COLUMN fare_paisa integer NOT NULL CHECK (fare_paisa > 0)
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'ALTER TABLE seat_reservations DROP COLUMN fare_paisa',
    );
    await queryRunner.query('DROP TABLE fares');
  }
}
