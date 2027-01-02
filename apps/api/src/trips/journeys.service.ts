import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { AppError } from '../common/app-error.js';
import { toDhakaTime } from '../common/dhaka-time.js';
import { calculateFare } from '../fares/calculate-fare.js';
import type { StationResponse } from '../stations/stations.dto.js';
import type { SeatClass } from '../trains/train.entity.js';
import type {
  JourneyDto,
  SearchTripsDto,
  SeatMapCoachResponse,
  SeatMapDto,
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

/**
 * SQL that is true if the seat is sold or held on any part of the journey. A
 * hold that is overdue does not count, even if it is not cleaned up yet.
 *
 * It compares stop numbers and does not use int4range. PostgreSQL may run this
 * before it checks the direction, and a backward range is an error.
 */
const isTaken = (trip: string, seat: string, from: string, to: string) =>
  `EXISTS (
    SELECT FROM seat_reservations taken
    JOIN bookings ON bookings.id = taken.booking_id
    WHERE taken.trip_id = ${trip} AND taken.seat_id = ${seat}
      AND taken.status IN ('held', 'confirmed')
      AND (taken.status = 'confirmed' OR bookings.hold_expires_at > now())
      AND taken.from_seq < ${to} AND taken.to_seq > ${from}
  )`;

/** Part of a trip, from one stop to a later one. */
export interface Journey {
  tripId: number;
  trainId: number;
  routeId: number;
  /** The day the train leaves its first stop: 2027-01-31. */
  serviceDate: string;
  fromSeq: number;
  toSeq: number;
  departsAt: Date;
  saleOpensAt: Date;
  km: number;
  fullKm: number;
}

/** What one passenger can do with a trip: travel from one stop to a later one. */
@Injectable()
export class JourneysService {
  constructor(private readonly db: DataSource) {}

  /** Trips that have not left "from" yet, earliest first. */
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
           (count(*) FILTER (
             WHERE NOT ${isTaken('trip.id', 'seat.id', 'board.seq', 'leave.seq')}
           ))::int AS free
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

  /** Fails if the trip does not go from "from" to "to". */
  async find(tripId: number, { from, to }: JourneyDto): Promise<Journey> {
    const [journey] = await this.db.query<Journey[]>(
      `SELECT trip.id AS "tripId", trip.train_id AS "trainId",
         trip.route_id AS "routeId", trip.sale_opens_at AS "saleOpensAt",
         trip.service_date::text AS "serviceDate",
         board.seq AS "fromSeq", leave.seq AS "toSeq",
         board.departs_at AS "departsAt",
         leave.chargeable_km - board.chargeable_km AS km,
         (SELECT max(chargeable_km) FROM trip_stops
           WHERE trip_id = trip.id) AS "fullKm"
       FROM trips trip
       LEFT JOIN trip_stops board
         ON board.trip_id = trip.id AND board.station_id = $2
       LEFT JOIN trip_stops leave
         ON leave.trip_id = trip.id AND leave.station_id = $3
       WHERE trip.id = $1`,
      [tripId, from, to],
    );
    if (!journey) {
      throw new AppError(404, 'TRIP_NOT_FOUND', 'This trip does not exist');
    }
    if (
      !journey.fromSeq ||
      !journey.toSeq ||
      journey.toSeq <= journey.fromSeq
    ) {
      throw new AppError(
        400,
        'NOT_ON_ROUTE',
        'This train does not go from the first station to the second',
      );
    }
    return journey;
  }

  /** Every seat that can be sold, without saying who has the taken ones. */
  async seatMap(
    tripId: number,
    { seatClass, ...stations }: SeatMapDto,
  ): Promise<SeatMapCoachResponse[]> {
    const journey = await this.find(tripId, stations);
    const coaches = await this.db.query<
      {
        code: string;
        seat_class: SeatClass;
        full_fare_paisa: number;
        seats: SeatMapCoachResponse['seats'];
      }[]
    >(
      `SELECT coach.code, coach.seat_class, fare.full_fare_paisa,
         json_agg(json_build_object(
           'id', seat.id,
           'number', seat.number,
           'free', NOT ${isTaken('$1', 'seat.id', '$2', '$3')}
         ) ORDER BY seat.number) AS seats
       FROM coaches coach
       JOIN seats seat ON seat.coach_id = coach.id
       JOIN fares fare
         ON fare.route_id = $5 AND fare.seat_class = coach.seat_class
       WHERE coach.train_id = $4
         AND coach.seat_class = COALESCE($6::seat_class, coach.seat_class)
       GROUP BY coach.id, fare.full_fare_paisa
       ORDER BY coach.code`,
      [
        tripId,
        journey.fromSeq,
        journey.toSeq,
        journey.trainId,
        journey.routeId,
        seatClass ?? null,
      ],
    );
    return coaches.map((coach) => ({
      code: coach.code,
      seatClass: coach.seat_class,
      farePaisa: calculateFare(
        coach.full_fare_paisa,
        journey.km,
        journey.fullKm,
      ),
      seats: coach.seats,
    }));
  }
}
