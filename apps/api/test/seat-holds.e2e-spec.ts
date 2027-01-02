import type { NestExpressApplication } from '@nestjs/platform-express';
import { DataSource } from 'typeorm';
import { BookingsService } from '../src/bookings/bookings.service.js';
import { Env } from '../src/config/env.js';
import { FaresService } from '../src/fares/fares.service.js';
import { createApp } from './support/create-app.js';
import { createRailwayWithTrips } from './support/railway.js';
import { signIn, type TestUser } from './support/users.js';

describe('Seat holds (e2e)', () => {
  let app: NestExpressApplication;
  let db: DataSource;
  let karim: TestUser;
  let rahim: TestUser;
  let railway: Awaited<ReturnType<typeof createRailwayWithTrips>>;
  let tripId: number;
  let seats: number[];
  let dhaka: number, cumilla: number, chattogram: number;

  beforeAll(async () => {
    app = await createApp();
    db = app.get(DataSource);
    karim = await signIn(app);
    rahim = await signIn(app);
    railway = await createRailwayWithTrips(app);
    [dhaka, , cumilla, , chattogram] = railway.stations.map(({ id }) => id);
    tripId = railway.trips[1].id;
    seats = railway.train.coaches[0].seats.map(({ id }) => id);
    await app.get(FaresService).save(railway.route.id, {
      fares: [{ seatClass: 'shovan_chair', fullFarePaisa: 34_500 }],
    });
  });
  beforeEach(() => db.query('TRUNCATE bookings CASCADE'));
  afterEach(() => vi.restoreAllMocks());
  afterAll(() => app.close());

  const journey = (seatIds: number[], from = dhaka, to = cumilla) => ({
    tripId,
    from,
    to,
    seats: seatIds.map((seatId, index) => ({
      seatId,
      passengerName: `Passenger ${index + 1}`,
    })),
  });
  const hold = (user: TestUser, ...args: Parameters<typeof journey>) =>
    user.send('post', '/bookings', journey(...args));
  const counts = async () => {
    const [row] = await db.query(
      `SELECT (SELECT count(*)::int FROM bookings) AS bookings,
         (SELECT count(*)::int FROM seat_reservations) AS seats`,
    );
    return row;
  };
  const makeOverdue = (id: string) =>
    db.query(
      `UPDATE bookings SET hold_expires_at = now() - interval '1 minute'
       WHERE id = $1`,
      [id],
    );

  it('holds seats and shows the price and when the hold ends', async () => {
    const before = Date.now();
    const { body } = await hold(karim, [seats[1], seats[0]]).expect(201);
    const { number, nameEn, nameBn } = railway.train;
    const date = railway.trips[1].serviceDate;
    expect(body).toEqual({
      id: expect.any(String),
      status: 'held',
      holdExpiresAt: expect.stringMatching(/\+06:00$/),
      totalPaisa: 41_000,
      tripId,
      train: { number, nameEn, nameBn },
      from: railway.stations[0],
      to: railway.stations[2],
      departsAt: `${date}T07:45:00+06:00`,
      arrivesAt: `${date}T11:05:00+06:00`,
      seats: [
        ['Passenger 2', 1],
        ['Passenger 1', 2],
      ].map(([passengerName, number]) => ({
        coach: 'KA',
        number,
        seatClass: 'shovan_chair',
        passengerName,
        farePaisa: 20_500,
      })),
    });
    const minutes = (Date.parse(body.holdExpiresAt) - before) / 60_000;
    expect(minutes).toBeGreaterThan(9.9);
    expect(minutes).toBeLessThan(10.1);
    await karim.send('get', `/bookings/${body.id}`).expect(200, body);
  });

  it('does not hold a taken seat, and saves nothing', async () => {
    await hold(karim, [seats[2]], dhaka, chattogram).expect(201);
    const before = await counts();
    // One of four is taken, so no seat is held.
    const { body } = await hold(rahim, seats).expect(409);
    expect(body.code).toBe('SEAT_TAKEN');
    expect(await counts()).toEqual(before);
    await hold(rahim, [seats[0], seats[1], seats[3]]).expect(201);
  });

  it('sells a seat again for another part of the route', async () => {
    await hold(karim, [seats[0]], dhaka, cumilla).expect(201);
    await hold(rahim, [seats[0]], cumilla, chattogram).expect(201);
  });

  it('gives a seat to only one of many people, quickly', async () => {
    const started = Date.now();
    const results = await Promise.all(
      Array.from({ length: 20 }, (_, index) =>
        // Half of them ask for the seats in the other order.
        hold(karim, index % 2 ? seats : seats.toReversed()),
      ),
    );
    const withStatus = (code: number) =>
      results.filter(({ status }) => status === code);
    expect(withStatus(201)).toHaveLength(1);
    expect(withStatus(409)).toHaveLength(19);
    expect(await counts()).toEqual({ bookings: 1, seats: 4 });
    // A deadlock takes at least a second.
    expect(Date.now() - started).toBeLessThan(1000);
  });

  it('takes over a seat when the hold is overdue', async () => {
    const { body: old } = await hold(karim, [seats[0], seats[1]]).expect(201);
    await makeOverdue(old.id);
    // Search and the seat map already count the seat as free.
    const { body: map } = await rahim
      .send('get', `/trips/${tripId}/seats?from=${dhaka}&to=${cumilla}`)
      .expect(200);
    expect(map[0].seats[0].free).toBe(true);

    await hold(rahim, [seats[0]]).expect(201);
    const { body } = await karim.send('get', `/bookings/${old.id}`);
    expect(body.status).toBe('expired');
    const left = await db.query(
      `SELECT DISTINCT status FROM seat_reservations WHERE booking_id = $1`,
      [old.id],
    );
    expect(left).toEqual([{ status: 'expired' }]);
  });

  it('never takes over a confirmed booking', async () => {
    const { body } = await hold(karim, [seats[0]]).expect(201);
    await makeOverdue(body.id);
    await db.query(`UPDATE bookings SET status = 'confirmed'`);
    await db.query(`UPDATE seat_reservations SET status = 'confirmed'`);
    await hold(rahim, [seats[0]]).expect(409);
  });

  it('lets only the passenger release a hold early, once', async () => {
    const { body } = await hold(karim, [seats[0]]).expect(201);
    const path = `/bookings/${body.id}`;
    await rahim.send('get', path).expect(404);
    await rahim.send('delete', `${path}/hold`).expect(404);
    await hold(rahim, [seats[0]]).expect(409);

    await karim.send('delete', `${path}/hold`).expect(204);
    await hold(rahim, [seats[0]]).expect(201);
    const again = await karim.send('delete', `${path}/hold`).expect(409);
    expect(again.body.code).toBe('NOT_HELD');
    const { body: released } = await karim.send('get', path).expect(200);
    expect(released.status).toBe('cancelled');
  });

  it('checks when the sale opens and when the train leaves', async () => {
    const service = app.get(BookingsService);
    const { saleOpensAt, serviceDate } = railway.trips[1];
    const at = (now: Date, from = dhaka) =>
      service
        .hold(karim.id, journey([seats[0]], from, chattogram), now)
        .then(({ id }) => service.release(karim.id, id))
        .then(
          () => 'held',
          ({ code }) => code,
        );
    expect(await at(new Date(saleOpensAt.getTime() - 1))).toBe(
      'NOT_ON_SALE_YET',
    );
    expect(await at(saleOpensAt)).toBe('held');
    expect(await at(new Date(`${serviceDate}T07:44:59+06:00`))).toBe('held');
    expect(await at(new Date(`${serviceDate}T07:45:00+06:00`))).toBe(
      'TRAIN_LEFT',
    );
    // The same train has not left Cumilla yet.
    expect(await at(new Date(`${serviceDate}T07:45:00+06:00`), cumilla)).toBe(
      'held',
    );
  });

  it('follows the booking window setting', async () => {
    vi.spyOn(app.get(Env), 'BOOKING_WINDOW_DAYS', 'get').mockReturnValue(1);
    const { body } = await hold(karim, [seats[0]]).expect(409);
    expect(body.code).toBe('NOT_ON_SALE_YET');
  });

  it('ends a hold when the train leaves, if that is sooner', async () => {
    const departsAt = new Date(Date.now() + 3 * 60_000);
    await db.query(
      `UPDATE trip_stops SET departs_at = $2 WHERE trip_id = $1 AND seq = 1`,
      [railway.trips[2].id, departsAt],
    );
    const { body } = await karim
      .send('post', '/bookings', {
        ...journey([seats[0]]),
        tripId: railway.trips[2].id,
      })
      .expect(201);
    expect(Date.parse(body.holdExpiresAt) / 1000).toBe(
      Math.floor(departsAt.getTime() / 1000),
    );
  });

  it('rejects seats that this trip does not sell', async () => {
    const other = await createRailwayWithTrips(app);
    for (const seatId of [
      other.train.coaches[0].seats[0].id,
      // This class has no fare.
      railway.train.coaches[1].seats[0].id,
      2_000_000_000,
    ]) {
      const { body } = await hold(karim, [seats[0], seatId]).expect(400);
      expect(body.code).toBe('SEAT_NOT_FOR_SALE');
    }
    expect(await counts()).toEqual({ bookings: 0, seats: 0 });
  });

  it('allows 1 to 4 different seats, each with a name', async () => {
    const send = (list: unknown[]) =>
      karim.send('post', '/bookings', { ...journey([]), seats: list });
    const [one] = journey([seats[0]]).seats;
    await send([]).expect(400);
    await send([one, one]).expect(400);
    await send([null]).expect(400);
    await send([{ ...one, passengerName: '  ' }]).expect(400);
    const { body } = await hold(karim, [1, 2, 3, 4, 5]).expect(400);
    expect(body.code).toBe('TOO_MANY_SEATS');
  });
});
