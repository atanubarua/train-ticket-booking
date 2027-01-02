import type { NestExpressApplication } from '@nestjs/platform-express';
import { randomUUID } from 'node:crypto';
import { DataSource } from 'typeorm';

interface Reservation {
  tripId: number;
  seatId: number;
  from: number;
  to: number;
  status?: string;
  farePaisa?: number;
}

/** Writes a booking with one seat straight to the database. Skips all checks. */
export async function reserve(
  app: NestExpressApplication,
  {
    tripId,
    seatId,
    from,
    to,
    status = 'confirmed',
    farePaisa = 100,
  }: Reservation,
): Promise<void> {
  await app.get(DataSource).query(
    `WITH new_user AS (
       INSERT INTO users (name, email, phone, password_hash)
       VALUES ('Sample User', $7, '+8801700000000', '') RETURNING id
     ), booking AS (
       INSERT INTO bookings (user_id, trip_id, from_seq, to_seq, status,
         total_paisa, hold_expires_at)
       SELECT id, $1, $3, $4, $5, $6, now() + interval '10 minutes' FROM new_user
       RETURNING id
     )
     INSERT INTO seat_reservations (booking_id, trip_id, seat_id, from_seq,
       to_seq, status, fare_paisa, passenger_name)
     SELECT id, $1, $2, $3, $4, $5, $6, 'Sample Passenger' FROM booking`,
    [
      tripId,
      seatId,
      from,
      to,
      status,
      farePaisa,
      `reservation-${randomUUID()}@example.com`,
    ],
  );
}
