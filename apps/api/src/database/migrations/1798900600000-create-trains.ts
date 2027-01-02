import type { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateTrains1798900600000 implements MigrationInterface {
  name = 'CreateTrains1798900600000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TYPE weekday AS ENUM (
        'sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'
      )
    `);
    await queryRunner.query(
      `CREATE TYPE railway_zone AS ENUM ('east', 'west')`,
    );
    await queryRunner.query(
      `CREATE TYPE seat_class AS ENUM ('shovan_chair', 'snigdha', 'ac_seat')`,
    );
    await queryRunner.query(`
      CREATE TABLE trains (
        id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        number integer NOT NULL,
        name_en text NOT NULL,
        name_bn text NOT NULL,
        route_id integer NOT NULL REFERENCES routes,
        departure_time time NOT NULL,
        weekly_off_day weekday,
        zone railway_zone NOT NULL,
        CONSTRAINT trains_number_unique UNIQUE (number)
      )
    `);
    await queryRunner.query('CREATE INDEX ON trains (route_id)');
    await queryRunner.query(`
      CREATE TABLE coaches (
        id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        train_id integer NOT NULL REFERENCES trains ON DELETE CASCADE,
        code text NOT NULL,
        seat_class seat_class NOT NULL,
        CONSTRAINT coaches_code_unique UNIQUE (train_id, code)
      )
    `);
    await queryRunner.query(`
      CREATE TABLE seats (
        id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        coach_id integer NOT NULL REFERENCES coaches ON DELETE CASCADE,
        number integer NOT NULL CHECK (number >= 1),
        CONSTRAINT seats_number_unique UNIQUE (coach_id, number)
      )
    `);
    // There is no ON DELETE here, so a seat with reservations stays.
    await queryRunner.query(`
      ALTER TABLE seat_reservations
        ADD CONSTRAINT seat_reservations_seat FOREIGN KEY (seat_id) REFERENCES seats
    `);
    await queryRunner.query('CREATE INDEX ON seat_reservations (seat_id)');
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP INDEX seat_reservations_seat_id_idx');
    await queryRunner.query(
      'ALTER TABLE seat_reservations DROP CONSTRAINT seat_reservations_seat',
    );
    await queryRunner.query('DROP TABLE seats, coaches, trains');
    await queryRunner.query('DROP TYPE seat_class, railway_zone, weekday');
  }
}
