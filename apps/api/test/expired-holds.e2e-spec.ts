import type { INestApplicationContext } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { DataSource } from 'typeorm';
import { BookingsService } from '../src/bookings/bookings.service.js';
import { HoldQueue } from '../src/bookings/hold-queue.js';
import { FaresService } from '../src/fares/fares.service.js';
import { HoldsJob } from '../src/jobs/holds.job.js';
import { ServerModule } from '../src/server.module.js';
import { createApp } from './support/create-app.js';
import { createRailwayWithTrips } from './support/railway.js';
import { signIn, type TestUser } from './support/users.js';

describe('Expired holds (e2e)', () => {
  let app: NestExpressApplication;
  let server: INestApplicationContext;
  let db: DataSource;
  let user: TestUser;
  let hold: (seats?: number) => Promise<string>;

  beforeAll(async () => {
    app = await createApp();
    db = app.get(DataSource);
    user = await signIn(app);
    const { route, trips, train, stations } = await createRailwayWithTrips(app);
    await app.get(FaresService).save(route.id, {
      fares: [{ seatClass: 'shovan_chair', fullFarePaisa: 34_500 }],
    });
    hold = async (seats = 1) => {
      const { body } = await user
        .send('post', '/bookings', {
          tripId: trips[1].id,
          from: stations[0].id,
          to: stations[4].id,
          seats: train.coaches[0].seats
            .slice(0, seats)
            .map(({ id }) => ({ seatId: id, passengerName: 'Karim Uddin' })),
        })
        .expect(201);
      return body.id;
    };
    // This one runs the background jobs.
    const module = await Test.createTestingModule({
      imports: [ServerModule],
    }).compile();
    server = await module.init();
  });
  beforeEach(() => db.query('TRUNCATE bookings CASCADE'));
  afterEach(() => vi.restoreAllMocks());
  afterAll(async () => {
    await server.close();
    await app.close();
  });

  const makeOverdue = () =>
    db.query(
      `UPDATE bookings SET hold_expires_at = now() - interval '1 minute'`,
    );
  /** The status of a booking, followed by the status of each seat. */
  const statuses = async (id: string) => {
    const rows = await db.query(
      `SELECT status FROM bookings WHERE id = $1
       UNION ALL SELECT status FROM seat_reservations WHERE booking_id = $1`,
      [id],
    );
    return rows.map(({ status }: { status: string }) => status);
  };
  /** The job is saved just after the response. */
  const job = (id: string) =>
    vi.waitFor(async () => {
      const found = await app.get(HoldQueue).queue.getJob(id);
      expect(found).toBeDefined();
      return found!;
    });

  it('plans a job for the moment the hold ends', async () => {
    const delay = (await job(await hold())).delay / 60_000;
    expect(delay).toBeGreaterThan(9.9);
    expect(delay).toBeLessThan(10.1);
  });

  it('releases the seats when the job runs', async () => {
    const id = await hold(3);
    await makeOverdue();
    // Runs it now and not in 10 minutes.
    await (await job(id)).promote();
    await vi.waitFor(
      async () => {
        expect(await statuses(id)).toEqual(Array(4).fill('expired'));
      },
      { timeout: 5000, interval: 50 },
    );
    await hold(3);
  });

  it('releases the seats when Redis has lost the job', async () => {
    const id = await hold(2);
    await job(id);
    await app.get(HoldQueue).queue.obliterate({ force: true });
    const cleanUp = () => server.get(HoldsJob).cleanUp();
    await cleanUp();
    expect(await statuses(id)).toEqual(Array(3).fill('held'));
    await makeOverdue();
    await cleanUp();
    expect(await statuses(id)).toEqual(Array(3).fill('expired'));
  });

  it('can run many times, and together', async () => {
    const id = await hold();
    await makeOverdue();
    const bookings = app.get(BookingsService);
    const counts = await Promise.all(
      Array.from({ length: 5 }, () => bookings.expireOverdueHolds()),
    );
    expect(counts.reduce((a, b) => a + b)).toBe(1);
    await bookings.expireHold(id);
    expect(await statuses(id)).toEqual(['expired', 'expired']);
  });

  it('does not expire a booking that is paid at the same moment', async () => {
    const id = await hold();
    await makeOverdue();
    const payment = db.createQueryRunner();
    await payment.startTransaction();
    await payment.query(`UPDATE bookings SET status = 'confirmed'`);
    await payment.query(`UPDATE seat_reservations SET status = 'confirmed'`);
    // This waits for the payment, and the clean-up skips the booking.
    const expired = app.get(BookingsService).expireHold(id);
    expect(await app.get(BookingsService).expireOverdueHolds()).toBe(0);
    await payment.commitTransaction();
    await payment.release();
    await expired;
    expect(await statuses(id)).toEqual(['confirmed', 'confirmed']);
  });

  it('holds seats at once while Redis does not answer', async () => {
    vi.spyOn(app.get(HoldQueue).queue, 'add').mockReturnValue(
      new Promise(() => {}),
    );
    expect(await statuses(await hold())).toEqual(['held', 'held']);
  });
});
