import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { BookingsService } from '../src/bookings/bookings.service.js';
import { Env } from '../src/config/env.js';
import { FaresService } from '../src/fares/fares.service.js';
import { FakePaymentProvider } from '../src/payments/fake/fake-provider.js';
import type { PaymentResult } from '../src/payments/payment-provider.js';
import { PaymentsService } from '../src/payments/payments.service.js';
import { createApp } from './support/create-app.js';
import { createRailwayWithTrips } from './support/railway.js';
import { signIn, type TestUser } from './support/users.js';

describe('Payment results (e2e)', () => {
  let app: NestExpressApplication;
  let db: DataSource;
  let user: TestUser;
  let provider: FakePaymentProvider;
  let payments: PaymentsService;
  let hold: (firstSeat?: number) => Promise<string>;

  beforeAll(async () => {
    app = await createApp();
    // The fake provider sends its results over HTTP, like a real one.
    await app.listen(0, '127.0.0.1');
    app.get(Env).API_URL = await app.getUrl();
    db = app.get(DataSource);
    provider = app.get(FakePaymentProvider);
    payments = app.get(PaymentsService);
    user = await signIn(app);
    const { route, trips, train, stations } = await createRailwayWithTrips(app);
    await app.get(FaresService).save(route.id, {
      fares: [{ seatClass: 'shovan_chair', fullFarePaisa: 34_500 }],
    });
    hold = async (firstSeat = 0) => {
      const { body } = await user
        .send('post', '/bookings', {
          tripId: trips[1].id,
          from: stations[0].id,
          to: stations[4].id,
          seats: train.coaches[0].seats
            .slice(firstSeat, firstSeat + 2)
            .map(({ id }) => ({ seatId: id, passengerName: 'Karim Uddin' })),
        })
        .expect(201);
      return body.id;
    };
  });
  beforeEach(() => db.query('TRUNCATE bookings CASCADE'));
  afterEach(() => vi.restoreAllMocks());
  afterAll(() => app.close());

  const start = async (bookingId: string, key = 'a'): Promise<string> => {
    const { body } = await user
      .send('post', `/bookings/${bookingId}/payments`)
      .set('idempotency-key', key)
      .expect(201);
    return body.id;
  };
  const holdAndStart = async () => {
    const booking = await hold();
    return { booking, payment: await start(booking) };
  };
  /** What the passenger does on the page of the provider. */
  const choose = (payment: string, body: object) =>
    request(app.getHttpServer())
      .post(`/fake-provider/payments/${payment}`)
      .send(body)
      .expect(204);
  const callback = (result: object, signature?: string) => {
    const body = JSON.stringify(result);
    return request(app.getHttpServer())
      .post('/payments/callback')
      .set('content-type', 'application/json')
      .set('x-payment-signature', signature ?? provider.sign(Buffer.from(body)))
      .send(body);
  };
  /** The booking, its two seats, and its payments in order. */
  const statuses = async (booking: string) => {
    const rows = await db.query(
      `SELECT status::text FROM bookings WHERE id = $1
       UNION ALL
       SELECT status::text FROM seat_reservations WHERE booking_id = $1
       UNION ALL
       (SELECT status FROM payments WHERE booking_id = $1 ORDER BY created_at)`,
      [booking],
    );
    return rows.map(({ status }: { status: string }) => status).join(' ');
  };
  const isRefunded = async (payment: string) =>
    (await provider.show(payment)).refunded;
  const endHold = () =>
    db.query(
      `UPDATE bookings SET hold_expires_at = now() - interval '1 minute'`,
    );
  /** Makes it time for the clean-up to look at all payments. */
  const checkOpen = async () => {
    await db.query(
      `UPDATE payments SET checked_at = checked_at - interval '2 minutes',
         created_at = created_at - interval '2 minutes'`,
    );
    await payments.checkOpen();
  };

  const CONFIRMED = 'confirmed confirmed confirmed succeeded';
  const HELD = 'held held held pending';

  it('confirms the booking and its seats', async () => {
    const { booking, payment } = await holdAndStart();
    await choose(payment, { outcome: 'succeeded' });
    expect(await statuses(booking)).toBe(CONFIRMED);
    // The clean-up of holds must not touch a paid booking.
    await endHold();
    await app.get(BookingsService).expireOverdueHolds();
    expect(await statuses(booking)).toBe(CONFIRMED);
  });

  it('confirms once when the result comes many times', async () => {
    const confirm = vi.spyOn(app.get(BookingsService), 'confirm');
    const { booking, payment } = await holdAndStart();
    await choose(payment, { outcome: 'succeeded', callbacks: 5 });
    await endHold();
    await callback((await provider.getResult(payment))!).expect(204);
    expect(await statuses(booking)).toBe(CONFIRMED);
    expect(confirm).toHaveBeenCalledOnce();
    expect(await isRefunded(payment)).toBe(false);
  });

  it('keeps the hold after a failed payment, so a second try can work', async () => {
    const { booking, payment } = await holdAndStart();
    await choose(payment, { outcome: 'failed' });
    expect(await statuses(booking)).toBe('held held held failed');
    await choose(await start(booking, 'b'), { outcome: 'succeeded' });
    expect(await statuses(booking)).toBe(
      'confirmed confirmed confirmed failed succeeded',
    );
  });

  it('returns the money when a failed payment succeeds after all', async () => {
    const { booking, payment } = await holdAndStart();
    await db.query(`UPDATE payments SET status = 'failed'`);
    await choose(payment, { outcome: 'succeeded' });
    expect(await statuses(booking)).toBe('held held held refunded');
    expect(await isRefunded(payment)).toBe(true);
  });

  it.each([
    ['ended but is still saved as held', 'held', endHold],
    [
      'was cleaned up',
      'expired',
      async () => {
        await endHold();
        await app.get(BookingsService).expireOverdueHolds();
      },
    ],
    [
      'was released by the passenger',
      'cancelled',
      async (booking: string) => {
        await user.send('delete', `/bookings/${booking}/hold`).expect(204);
      },
    ],
  ])('refunds when the hold %s', async (_, status, end) => {
    const { booking, payment } = await holdAndStart();
    await end(booking);
    await choose(payment, { outcome: 'succeeded', callbacks: 3 });
    expect(await statuses(booking)).toBe(
      `${status} ${status} ${status} refunded`,
    );
    expect(await isRefunded(payment)).toBe(true);
  });

  it('changes nothing for a wrong signature, amount or currency', async () => {
    const { booking, payment } = await holdAndStart();
    const good: PaymentResult = {
      paymentId: payment,
      status: 'succeeded',
      amountPaisa: 69_000,
      currency: 'BDT',
    };
    await callback(good, 'a'.repeat(64)).expect(401);
    await callback(good, '').expect(401);
    await request(app.getHttpServer()).post('/payments/callback').expect(401);
    for (const wrong of [{ amountPaisa: 68_999 }, { currency: 'USD' }]) {
      const { body } = await callback({ ...good, ...wrong }).expect(422);
      expect(body.code).toBe('WRONG_AMOUNT');
    }
    await callback({ ...good, paymentId: booking }).expect(404);
    expect(await statuses(booking)).toBe(HELD);
    await callback(good).expect(204);
    expect(await statuses(booking)).toBe(CONFIRMED);
  });

  it.each([
    ['succeeded', CONFIRMED],
    ['failed', 'held held held failed'],
  ])('asks for a result that never came: %s', async (outcome, expected) => {
    const { booking, payment } = await holdAndStart();
    await checkOpen();
    expect(await statuses(booking)).toBe(HELD);
    await choose(payment, { outcome, callbacks: 0 });
    // Too early: the last check was a moment ago.
    await payments.checkOpen();
    expect(await statuses(booking)).toBe(HELD);
    await checkOpen();
    expect(await statuses(booking)).toBe(expected);
  });

  it('repeats a refund that did not work', async () => {
    const { booking, payment } = await holdAndStart();
    await endHold();
    vi.spyOn(provider, 'refund').mockRejectedValueOnce(new Error('no answer'));
    await choose(payment, { outcome: 'succeeded' });
    expect(await statuses(booking)).toBe('held held held refund_due');
    expect(await isRefunded(payment)).toBe(false);
    await checkOpen();
    expect(await statuses(booking)).toBe('held held held refunded');
    expect(await isRefunded(payment)).toBe(true);
  });

  it('checks other payments when the provider fails for one', async () => {
    const bookings = [await hold(0), await hold(2)];
    for (const [index, booking] of bookings.entries()) {
      const payment = await start(booking, `key-${index}`);
      await choose(payment, { outcome: 'succeeded', callbacks: 0 });
    }
    vi.spyOn(provider, 'getResult').mockRejectedValueOnce(new Error('down'));
    const found = async () =>
      (await Promise.all(bookings.map(statuses))).filter(
        (status) => status === CONFIRMED,
      ).length;
    await checkOpen();
    expect(await found()).toBe(1);
    await checkOpen();
    expect(await found()).toBe(2);
  });

  it('has one winner when payment and expiry happen together', async () => {
    const bookings = app.get(BookingsService);
    for (let round = 0; round < 15; round++) {
      await db.query('TRUNCATE bookings CASCADE');
      const { booking, payment } = await holdAndStart();
      await choose(payment, { outcome: 'succeeded', callbacks: 0 });
      const result = (await provider.getResult(payment))!;
      await db.query(
        `UPDATE bookings SET hold_expires_at =
           clock_timestamp() + make_interval(secs => $1)`,
        [round / 1000],
      );
      await Promise.all([
        callback(result).expect(204),
        bookings.expireHold(booking),
        bookings.expireOverdueHolds(),
        callback(result).expect(204),
      ]);
      await bookings.expireOverdueHolds();
      const paid = !(await isRefunded(payment));
      expect(await statuses(booking)).toBe(
        paid ? CONFIRMED : 'expired expired expired refunded',
      );
    }
  });
});
