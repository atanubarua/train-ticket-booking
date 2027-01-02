import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { toDhakaTime } from '../common/dhaka-time.js';
import { calculateFare } from '../fares/calculate-fare.js';
import type { StationResponse } from '../stations/stations.dto.js';
import type { SeatClass } from '../trains/train.entity.js';
import type {
  SearchTripsDto,
  TripResponse,
  TripTrainResponse,
} from './trips.dto.js';

/** One class on one trip. */
interface SearchRow {
  id: number;
  train: TripTrainResponse;
  from: StationResponse;
  to: StationResponse;
  departs_at: Date;
  arrives_at: Date;
  sale_opens_at: Date;
  seat_class: SeatClass;
  full_fare_paisa: number;
  km: number;
  full_km: number;
  free_seats: number;
}

/** What one passenger can do with a trip: travel from one stop to a later one. */
@Injectable()
export class JourneysService {
  constructor(private readonly db: DataSource) {}

  /**
   * Trips that have not left "from" yet, earliest first.
   *
   * The seat count compares stop numbers and does not use int4range. PostgreSQL
   * may count before it checks the direction, and a backward range is an error.
   */
  async search(
    { from, to, date, seatClass }: SearchTripsDto,
    now = new Date(),
  ): Promise<TripResponse[]> {
    const rows = await this.db.query<SearchRow[]>(
      `SELECT trip.id, trip.sale_opens_at,
         json_build_object('number', train.number, 'nameEn', train.name_en,
           'nameBn', train.name_bn) AS train,
         json_build_object('id', origin.id, 'code', origin.code,
           'nameEn', origin.name_en, 'nameBn', origin.name_bn) AS "from",
         json_build_object('id', target.id, 'code', target.code,
           'nameEn', target.name_en, 'nameBn', target.name_bn) AS "to",
         board.departs_at, leave.arrives_at,
         fare.seat_class, fare.full_fare_paisa,
         leave.chargeable_km - board.chargeable_km AS km,
         (SELECT max(chargeable_km) FROM trip_stops
           WHERE trip_id = trip.id) AS full_km,
         seats.free AS free_seats
       FROM trip_stops board
       JOIN trip_stops leave
         ON leave.trip_id = board.trip_id AND leave.seq > board.seq
       JOIN stations origin ON origin.id = board.station_id
       JOIN stations target ON target.id = leave.station_id
       JOIN trips trip ON trip.id = board.trip_id
       JOIN trains train ON train.id = trip.train_id
       JOIN fares fare ON fare.route_id = trip.route_id
       CROSS JOIN LATERAL (
         SELECT count(*)::int AS total,
           (count(*) FILTER (WHERE NOT EXISTS (
             SELECT FROM seat_reservations taken
             WHERE taken.trip_id = trip.id AND taken.seat_id = seat.id
               AND taken.status IN ('held', 'confirmed')
               AND taken.from_seq < leave.seq AND taken.to_seq > board.seq
           )))::int AS free
         FROM coaches coach
         JOIN seats seat ON seat.coach_id = coach.id
         WHERE coach.train_id = trip.train_id
           AND coach.seat_class = fare.seat_class
       ) AS seats
       WHERE board.station_id = $1 AND leave.station_id = $2
         AND board.departs_at >= $3::date::timestamp AT TIME ZONE 'Asia/Dhaka'
         AND board.departs_at < ($3::date + 1)::timestamp AT TIME ZONE 'Asia/Dhaka'
         AND board.departs_at > $4
         AND fare.seat_class = COALESCE($5::seat_class, fare.seat_class)
         AND seats.total > 0
       ORDER BY board.departs_at, trip.id, fare.seat_class`,
      [from, to, date, now, seatClass ?? null],
    );

    const trips = new Map<number, TripResponse>();
    for (const row of rows) {
      const trip: TripResponse = trips.get(row.id) ?? {
        id: row.id,
        train: row.train,
        from: row.from,
        to: row.to,
        departsAt: toDhakaTime(row.departs_at),
        arrivesAt: toDhakaTime(row.arrives_at),
        saleOpensAt: toDhakaTime(row.sale_opens_at),
        classes: [],
      };
      trip.classes.push({
        seatClass: row.seat_class,
        farePaisa: calculateFare(row.full_fare_paisa, row.km, row.full_km),
        freeSeats: row.free_seats,
      });
      trips.set(row.id, trip);
    }
    return [...trips.values()];
  }
}
