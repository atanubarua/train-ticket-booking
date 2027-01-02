import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { Env } from '../config/env.js';

@Injectable()
export class TripsService {
  constructor(
    private readonly db: DataSource,
    private readonly env: Env,
  ) {}

  /**
   * Creates the trips that are missing in the booking window, and returns how
   * many. Trips that already exist do not change.
   *
   * It is one statement, so a trip never exists without its stops. The unique
   * rule on the table stops duplicates when two app instances run it together,
   * and the fixed order stops them from blocking each other.
   */
  async createUpcoming(now = new Date()): Promise<number> {
    const [{ count }] = await this.db.query<[{ count: number }]>(
      `WITH new_trips AS (
         INSERT INTO trips (train_id, route_id, service_date, sale_opens_at)
         SELECT t.id, t.route_id, day,
           (day - ($2::int - 1)
             + CASE t.zone WHEN 'east' THEN $3::time ELSE $4::time END
           ) AT TIME ZONE 'Asia/Dhaka'
         FROM trains t
         CROSS JOIN generate_series(0, $2::int - 1) AS n
         CROSS JOIN LATERAL (
           SELECT ($1::timestamptz AT TIME ZONE 'Asia/Dhaka')::date + n AS day
         ) AS days
         WHERE t.weekly_off_day::text IS DISTINCT FROM to_char(day, 'FMday')
         ORDER BY t.id, day
         ON CONFLICT (train_id, service_date) DO NOTHING
         RETURNING id, train_id, route_id, service_date
       ), new_stops AS (
         INSERT INTO trip_stops
           (trip_id, seq, station_id, arrives_at, departs_at, chargeable_km)
         SELECT trip.id, stop.seq, stop.station_id,
           leaves.at + make_interval(mins => stop.arrival_minute),
           leaves.at + make_interval(mins => stop.departure_minute),
           stop.chargeable_km
         FROM new_trips trip
         JOIN trains t ON t.id = trip.train_id
         JOIN route_stops stop ON stop.route_id = trip.route_id
         CROSS JOIN LATERAL (
           SELECT (trip.service_date + t.departure_time)
             AT TIME ZONE 'Asia/Dhaka' AS at
         ) AS leaves
       )
       SELECT count(*)::int AS count FROM new_trips`,
      [
        now,
        this.env.BOOKING_WINDOW_DAYS,
        this.env.SALE_OPENS_EAST,
        this.env.SALE_OPENS_WEST,
      ],
    );
    return count;
  }
}
