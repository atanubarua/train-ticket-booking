import type { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateTrips1798900800000 implements MigrationInterface {
  name = 'CreateTrips1798900800000';

  async up(queryRunner: QueryRunner): Promise<void> {
    // service_date is the day the train leaves its first stop, in Asia/Dhaka.
    await queryRunner.query(`
      CREATE TABLE trips (
        id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        train_id integer NOT NULL REFERENCES trains ON DELETE CASCADE,
        route_id integer NOT NULL REFERENCES routes,
        service_date date NOT NULL,
        sale_opens_at timestamptz NOT NULL,
        CONSTRAINT one_trip_a_day UNIQUE (train_id, service_date)
      )
    `);
    await queryRunner.query('CREATE INDEX ON trips (route_id)');
    // A copy of the route, so later changes to the route do not reach the trip.
    await queryRunner.query(`
      CREATE TABLE trip_stops (
        trip_id integer NOT NULL REFERENCES trips ON DELETE CASCADE,
        seq integer NOT NULL,
        station_id integer NOT NULL REFERENCES stations,
        arrives_at timestamptz NOT NULL,
        departs_at timestamptz NOT NULL,
        chargeable_km integer NOT NULL,
        PRIMARY KEY (trip_id, seq),
        UNIQUE (trip_id, station_id)
      )
    `);
    await queryRunner.query(
      'CREATE INDEX ON trip_stops (station_id, departs_at)',
    );
    // Both ends of a journey must be real stops. There is no ON DELETE, so a
    // trip with reservations stays.
    await queryRunner.query(`
      ALTER TABLE seat_reservations
        ADD CONSTRAINT journey_starts_at_stop
          FOREIGN KEY (trip_id, from_seq) REFERENCES trip_stops,
        ADD CONSTRAINT journey_ends_at_stop
          FOREIGN KEY (trip_id, to_seq) REFERENCES trip_stops
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE seat_reservations
        DROP CONSTRAINT journey_starts_at_stop,
        DROP CONSTRAINT journey_ends_at_stop
    `);
    await queryRunner.query('DROP TABLE trip_stops, trips');
  }
}
