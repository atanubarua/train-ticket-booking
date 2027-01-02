import type { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateStationsAndRoutes1798900500000 implements MigrationInterface {
  name = 'CreateStationsAndRoutes1798900500000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE stations (
        id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        code text NOT NULL,
        name_en text NOT NULL,
        name_bn text NOT NULL,
        CONSTRAINT stations_code_unique UNIQUE (code)
      )
    `);
    await queryRunner.query(`
      CREATE TABLE routes (
        id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        name text NOT NULL,
        CONSTRAINT routes_name_unique UNIQUE (name)
      )
    `);
    // Times are minutes after the train leaves the first stop.
    await queryRunner.query(`
      CREATE TABLE route_stops (
        route_id integer NOT NULL REFERENCES routes ON DELETE CASCADE,
        seq integer NOT NULL CHECK (seq >= 1),
        station_id integer NOT NULL REFERENCES stations,
        arrival_minute integer NOT NULL CHECK (arrival_minute >= 0),
        departure_minute integer NOT NULL,
        chargeable_km integer NOT NULL CHECK (chargeable_km >= 0),
        PRIMARY KEY (route_id, seq),
        UNIQUE (route_id, station_id),
        CHECK (arrival_minute <= departure_minute)
      )
    `);
    await queryRunner.query('CREATE INDEX ON route_stops (station_id)');
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE route_stops');
    await queryRunner.query('DROP TABLE routes');
    await queryRunner.query('DROP TABLE stations');
  }
}
