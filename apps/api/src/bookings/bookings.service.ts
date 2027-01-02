import { Injectable } from '@nestjs/common';
import { DataSource, type EntityManager } from 'typeorm';
import { AppError } from '../common/app-error.js';
import { toDhakaTime } from '../common/dhaka-time.js';
import { Env } from '../config/env.js';
import { isOverlap } from '../database/errors.js';
import { retryDeadlocks } from '../database/retry.js';
import { calculateFare } from '../fares/calculate-fare.js';
import type { StationResponse } from '../stations/stations.dto.js';
import { type Journey, JourneysService } from '../trips/journeys.service.js';
import type { TripTrainResponse } from '../trips/trips.dto.js';
import { HoldQueue } from './hold-queue.js';
import type {
  BookedSeatResponse,
  BookingResponse,
  BookingStatus,
  HoldSeatDto,
  HoldSeatsDto,
} from './bookings.dto.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const CLEAN_UP_BATCH = 500;

interface BookingRow {
  id: string;
  status: BookingStatus;
  hold_expires_at: Date;
  total_paisa: number;
  trip_id: number;
  train: TripTrainResponse;
  from: StationResponse;
  to: StationResponse;
  departs_at: Date;
  arrives_at: Date;
  seats: BookedSeatResponse[];
}

/**
 * Holds are kept only in PostgreSQL. Their time always comes from the clock of
 * the database, so all app instances agree on when a hold ends.
 */
@Injectable()
export class BookingsService {
  constructor(
    private readonly db: DataSource,
    private readonly journeys: JourneysService,
    private readonly env: Env,
    private readonly holds: HoldQueue,
  ) {}

  /** Keeps all the seats for a short time while the passenger pays, or none. */
  async hold(
    userId: string,
    { tripId, seats, ...stations }: HoldSeatsDto,
    now = new Date(),
  ): Promise<BookingResponse> {
    if (seats.length > this.env.SEAT_LIMIT) {
      throw new AppError(
        400,
        'TOO_MANY_SEATS',
        `One booking can have at most ${this.env.SEAT_LIMIT} seats`,
      );
    }
    const journey = await this.journeys.find(tripId, stations);
    this.checkOnSale(journey, now);
    const fares = await this.fares(journey, seats);

    const id = await retryDeadlocks(() =>
      this.db.transaction((manager) =>
        this.saveHold(manager, userId, journey, seats, fares),
      ),
    ).catch((error) => {
      if (!isOverlap(error)) throw error;
      throw new AppError(
        409,
        'SEAT_TAKEN',
        'One of these seats is not free any more. Choose another one',
      );
    });
    const booking = await this.get(userId, id);
    // Not awaited: when Redis is down, this waits until it is back.
    void this.holds.plan(id, new Date(booking.holdExpiresAt));
    return booking;
  }

  /** Does nothing if the hold is not overdue, or has already ended. */
  async expireHold(id: string): Promise<void> {
    await expireHolds(this.db, 'id = $1', [id]);
  }

  /** Ends all overdue holds, and returns how many. */
  async expireOverdueHolds(): Promise<number> {
    let total = 0;
    let count: number;
    do {
      count = await expireHolds(this.db, 'true', [], CLEAN_UP_BATCH);
      total += count;
    } while (count === CLEAN_UP_BATCH);
    return total;
  }

  /**
   * Makes the booking final after payment. False if the hold has ended, because
   * then somebody else may already have the seats.
   */
  async confirm(manager: EntityManager, id: string): Promise<boolean> {
    const [{ confirmed }] = await manager.query<[{ confirmed: boolean }]>(
      `WITH confirmed AS (
         UPDATE bookings SET status = 'confirmed'
         WHERE id = $1 AND status = 'held'
           AND hold_expires_at > clock_timestamp()
         RETURNING id
       ), seats AS (
         UPDATE seat_reservations SET status = 'confirmed'
         WHERE booking_id IN (SELECT id FROM confirmed)
       )
       SELECT EXISTS (SELECT FROM confirmed) AS confirmed`,
      [id],
    );
    return confirmed;
  }

  /** Gives the seats back before the hold ends. */
  async release(userId: string, id: string): Promise<void> {
    const [{ found, released }] = await this.db.query<
      [{ found: boolean; released: boolean }]
    >(
      `WITH released AS (
         UPDATE bookings SET status = 'cancelled'
         WHERE id = $1 AND user_id = $2 AND status = 'held'
         RETURNING id
       ), seats AS (
         UPDATE seat_reservations SET status = 'cancelled'
         WHERE booking_id IN (SELECT id FROM released)
       )
       SELECT EXISTS (SELECT FROM released) AS released,
         EXISTS (SELECT FROM bookings WHERE id = $1 AND user_id = $2) AS found`,
      [id, userId],
    );
    if (!found) throw bookingNotFound();
    if (!released) {
      throw new AppError(
        409,
        'NOT_HELD',
        'These seats are not on hold any more',
      );
    }
  }

  /** Another user's booking looks like one that does not exist. */
  async get(userId: string, id: string): Promise<BookingResponse> {
    const [row] = await this.db.query<BookingRow[]>(
      `SELECT booking.id, booking.hold_expires_at, booking.total_paisa,
         booking.trip_id,
         -- The clean-up may be a little late.
         CASE WHEN booking.status = 'held' AND booking.hold_expires_at <= now()
           THEN 'expired' ELSE booking.status END AS status,
         json_build_object('number', train.number, 'nameEn', train.name_en,
           'nameBn', train.name_bn) AS train,
         json_build_object('id', origin.id, 'code', origin.code,
           'nameEn', origin.name_en, 'nameBn', origin.name_bn) AS "from",
         json_build_object('id', target.id, 'code', target.code,
           'nameEn', target.name_en, 'nameBn', target.name_bn) AS "to",
         board.departs_at, leave.arrives_at,
         (SELECT json_agg(json_build_object(
             'coach', coach.code,
             'number', seat.number,
             'seatClass', coach.seat_class,
             'passengerName', reserved.passenger_name,
             'farePaisa', reserved.fare_paisa
           ) ORDER BY coach.code, seat.number)
          FROM seat_reservations reserved
          JOIN seats seat ON seat.id = reserved.seat_id
          JOIN coaches coach ON coach.id = seat.coach_id
          WHERE reserved.booking_id = booking.id) AS seats
       FROM bookings booking
       JOIN trips trip ON trip.id = booking.trip_id
       JOIN trains train ON train.id = trip.train_id
       JOIN trip_stops board
         ON board.trip_id = trip.id AND board.seq = booking.from_seq
       JOIN trip_stops leave
         ON leave.trip_id = trip.id AND leave.seq = booking.to_seq
       JOIN stations origin ON origin.id = board.station_id
       JOIN stations target ON target.id = leave.station_id
       WHERE booking.id = $1 AND booking.user_id = $2`,
      [id, userId],
    );
    if (!row) throw bookingNotFound();
    return {
      id: row.id,
      status: row.status,
      holdExpiresAt: toDhakaTime(row.hold_expires_at),
      totalPaisa: row.total_paisa,
      tripId: row.trip_id,
      train: row.train,
      from: row.from,
      to: row.to,
      departsAt: toDhakaTime(row.departs_at),
      arrivesAt: toDhakaTime(row.arrives_at),
      seats: row.seats,
    };
  }

  private checkOnSale(journey: Journey, now: Date): void {
    const daysAhead = this.env.BOOKING_WINDOW_DAYS - 1;
    const lastDay = toDhakaTime(
      new Date(now.getTime() + daysAhead * DAY_MS),
    ).slice(0, 10);
    if (journey.serviceDate > lastDay || now < journey.saleOpensAt) {
      throw new AppError(
        409,
        'NOT_ON_SALE_YET',
        'Tickets for this trip are not on sale yet',
      );
    }
    if (now >= journey.departsAt) {
      throw new AppError(
        409,
        'TRAIN_LEFT',
        'This train has already left the station',
      );
    }
  }

  /** The fare of each seat for this journey. */
  private async fares(
    journey: Journey,
    seats: HoldSeatDto[],
  ): Promise<Map<number, number>> {
    const rows = await this.db.query<{ id: number; full_fare_paisa: number }[]>(
      `SELECT seat.id, fare.full_fare_paisa
       FROM seats seat
       JOIN coaches coach ON coach.id = seat.coach_id
       JOIN fares fare
         ON fare.route_id = $2 AND fare.seat_class = coach.seat_class
       WHERE coach.train_id = $1 AND seat.id = ANY($3)`,
      [journey.trainId, journey.routeId, seats.map(({ seatId }) => seatId)],
    );
    if (rows.length < seats.length) {
      throw new AppError(
        400,
        'SEAT_NOT_FOR_SALE',
        'This trip does not sell one of these seats',
      );
    }
    return new Map(
      rows.map(({ id, full_fare_paisa }) => [
        id,
        calculateFare(full_fare_paisa, journey.km, journey.fullKm),
      ]),
    );
  }

  private async saveHold(
    manager: EntityManager,
    userId: string,
    { tripId, fromSeq, toSeq, departsAt }: Journey,
    seats: HoldSeatDto[],
    fares: Map<number, number>,
  ): Promise<string> {
    // One order for everybody, so two bookings cannot wait for each other.
    const ordered = seats.toSorted((a, b) => a.seatId - b.seatId);
    const seatIds = ordered.map(({ seatId }) => seatId);

    // People who want the same seat wait here for a moment, in a queue. Without
    // this the rule below still stops double booking, but it does so with
    // deadlocks, and PostgreSQL needs a second to notice each one.
    await manager.query(
      `SELECT pg_advisory_xact_lock($1, seat_id)
       FROM unnest($2::int[]) WITH ORDINALITY AS list (seat_id, position)
       ORDER BY position`,
      [tripId, seatIds],
    );
    // In case the background job has not done it yet.
    await expireHolds(
      manager,
      `id IN (
         SELECT booking_id FROM seat_reservations
         WHERE trip_id = $1 AND seat_id = ANY($2) AND status = 'held'
       )`,
      [tripId, seatIds],
    );

    const total = seatIds.reduce((sum, id) => sum + fares.get(id)!, 0);
    const [{ id }] = await manager.query<[{ id: string }]>(
      `INSERT INTO bookings
         (user_id, trip_id, from_seq, to_seq, status, total_paisa, hold_expires_at)
       VALUES ($1, $2, $3, $4, 'held', $5,
         -- Nobody can use a seat after the train has left.
         LEAST(clock_timestamp() + make_interval(mins => $6), $7))
       RETURNING id`,
      [userId, tripId, fromSeq, toSeq, total, this.env.HOLD_MINUTES, departsAt],
    );
    // The rule no_overlapping_journeys rejects all rows if one seat is taken.
    await manager.query(
      `INSERT INTO seat_reservations (booking_id, trip_id, from_seq, to_seq,
         status, seat_id, passenger_name, fare_paisa)
       SELECT $1, $2, $3, $4, 'held', seat_id, name, fare
       FROM unnest($5::int[], $6::text[], $7::int[]) WITH ORDINALITY
         AS list (seat_id, name, fare, position)
       ORDER BY position`,
      [
        id,
        tripId,
        fromSeq,
        toSeq,
        seatIds,
        ordered.map(({ passengerName }) => passengerName),
        seatIds.map((seatId) => fares.get(seatId)),
      ],
    );
    return id;
  }
}

/**
 * Ends the overdue holds that match, together with their seats, and returns how
 * many. It is one statement, so it does both or nothing, and it can run twice.
 *
 * With a batch size it skips bookings that another process is working on.
 *
 * It locks the bookings first and then checks them again. A booking that was
 * paid in the meantime is not "held" any more, so it stays.
 */
async function expireHolds(
  db: DataSource | EntityManager,
  where: string,
  params: unknown[] = [],
  batch?: number,
): Promise<number> {
  const [{ count }] = await db.query<[{ count: number }]>(
    `WITH overdue AS (
       SELECT id FROM bookings
       WHERE status = 'held' AND hold_expires_at <= clock_timestamp()
         AND ${where}
       ORDER BY id
       ${batch ? `LIMIT ${batch} FOR UPDATE SKIP LOCKED` : 'FOR UPDATE'}
     ), ended AS (
       UPDATE bookings SET status = 'expired'
       WHERE id IN (SELECT id FROM overdue)
     ), seats AS (
       UPDATE seat_reservations SET status = 'expired'
       WHERE booking_id IN (SELECT id FROM overdue)
     )
     SELECT count(*)::int AS count FROM overdue`,
    params,
  );
  return count;
}

const bookingNotFound = () =>
  new AppError(404, 'BOOKING_NOT_FOUND', 'This booking does not exist');
