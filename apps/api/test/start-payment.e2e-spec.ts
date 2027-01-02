import type { NestExpressApplication } from '@nestjs/platform-express';
import { DataSource } from 'typeorm';
import { FaresService } from '../src/fares/fares.service.js';
import { PaymentProvider } from '../src/payments/payment-provider.js';
import { createApp } from './support/create-app.js';
import { createRailwayWithTrips } from './support/railway.js';
import { signIn, type TestUser } from './support/users.js';

describe('Starting a payment (e2e)', () => {
  let app: NestExpressApplication;
  let db: DataSource;
  let karim: TestUser;
  let rahim: TestUser;
  let hold: (seat?: number) => Promise<string>;

  beforeAll(async () => {
    app = await createApp();
    db = app.get(DataSource);
    karim = await signIn(app);
    rahim = await signIn(app);
    const { route, trips, train, stations } = await createRailwayWithTrips(app);
    await app.get(FaresService).save(route.id, {
      fares: [{ seatClass: 'shovan_chair', fullFarePaisa: 34_500 }],
    });
    hold = async (seat = 0) => {
      const { body } = await karim
        .send('post', '/bookings', {
          tripId: trips[1].id,
          from: stations[0].id,
          to: stations[4].id,
          seats: [
            {
              seatId: train.coaches[0].seats[seat].id,
              passengerName: 'Karim Uddin',
            },
          ],
        })
        .expect(201);
      return body.id;
    };
  });
  beforeEach(() => db.query('TRUNCATE bookings CASCADE'));
  afterEach(() => vi.restoreAllMocks());
  afterAll(() => app.close());

  const pay = (bookingId: string, key: string, user = karim, body = {}) =>
    user
      .send('post', `/bookings/${bookingId}/payments`, body)
      .set('idempotency-key', key);
  const payments = () => db.query('SELECT * FROM payments');
  const fail = () => db.query(`UPDATE payments SET status = 'failed'`);
  const endHold = () =>
    db.query(
      `UPDATE bookings SET hold_expires_at = now() - interval '1 minute'`,
    );

  it('takes the amount from the booking', async () => {
    const id = await hold();
    const { body } = await pay(id, 'a', karim, { amountPaisa: 1 }).expect(201);
    expect(body).toEqual({
      id: expect.any(String),
      bookingId: id,
      status: 'pending',
      amountPaisa: 34_500,
      currency: 'BDT',
      checkoutUrl: expect.stringContaining(body.id),
    });
    expect(await app.get(PaymentProvider).getResult(body.id)).toEqual({
      paymentId: body.id,
      status: 'pending',
      amountPaisa: 34_500,
      currency: 'BDT',
    });
  });

  it.each([
    ['the same key', () => 'a'],
    ['different keys', (index: number) => `key-${index}`],
  ])('makes one payment for many requests with %s', async (_, key) => {
    const id = await hold();
    const replies = await Promise.all(
      Array.from({ length: 10 }, (_, index) => pay(id, key(index))),
    );
    expect(replies.map(({ status }) => status)).toEqual(Array(10).fill(201));
    expect(new Set(replies.map(({ body }) => body.id)).size).toBe(1);
    expect(await payments()).toHaveLength(1);
  });

  it('rejects a key that was used for another booking', async () => {
    const [first, second] = [await hold(0), await hold(1)];
    const replies = await Promise.all([pay(first, 'a'), pay(second, 'a')]);
    expect(
      replies.map(({ status }) => status).toSorted((a, b) => a - b),
    ).toEqual([201, 422]);
    expect(await payments()).toHaveLength(1);
    for (const id of [first, second]) await pay(id, 'b');
    const { body } = await pay(second, 'b').expect(422);
    expect(body.code).toBe('IDEMPOTENCY_KEY_REUSED');
  });

  it('needs a key', async () => {
    const id = await hold();
    await karim.send('post', `/bookings/${id}/payments`).expect(400);
    await pay(id, 'x'.repeat(201)).expect(400);
  });

  it('lets only the owner pay, and keys of users are separate', async () => {
    const id = await hold();
    await pay(id, 'a').expect(201);
    await pay(id, 'a', rahim).expect(404);
  });

  it('allows another try after a failed payment', async () => {
    const id = await hold();
    const first = await pay(id, 'a').expect(201);
    await fail();
    const again = await pay(id, 'a').expect(201);
    expect(again.body).toEqual({ ...first.body, status: 'failed' });
    const second = await pay(id, 'b').expect(201);
    expect(second.body.id).not.toBe(first.body.id);
    expect(second.body.status).toBe('pending');
  });

  it('does not start after the hold has ended', async () => {
    const id = await hold();
    const first = await pay(id, 'a').expect(201);
    await endHold();
    // The same request still gets its answer.
    expect((await pay(id, 'a').expect(201)).body).toEqual(first.body);
    await fail();
    const { body } = await pay(id, 'b').expect(409);
    expect(body.code).toBe('HOLD_ENDED');

    await db.query('TRUNCATE bookings CASCADE');
    const released = await hold();
    await karim.send('delete', `/bookings/${released}/hold`).expect(204);
    await pay(released, 'c').expect(409);
    expect(await payments()).toEqual([]);
  });

  it('opens the same payment again when the provider did not answer', async () => {
    const id = await hold();
    const provider = app.get(PaymentProvider);
    const start = vi
      .spyOn(provider, 'start')
      .mockRejectedValueOnce(new Error('no answer'));
    const { body } = await pay(id, 'a').expect(503);
    expect(body.code).toBe('PAYMENT_UNAVAILABLE');
    await pay(id, 'a').expect(201);
    const [first, second] = start.mock.calls;
    expect(second).toEqual(first);
    expect(await payments()).toHaveLength(1);
  });

  it('does not keep the booking locked while the provider is slow', async () => {
    const id = await hold();
    vi.spyOn(app.get(PaymentProvider), 'start').mockImplementation(async () => {
      // This would wait forever if the transaction was still open.
      await karim.send('delete', `/bookings/${id}/hold`).expect(204);
      return { checkoutUrl: 'http://example.test/pay' };
    });
    await pay(id, 'a').expect(201);
  });
});
