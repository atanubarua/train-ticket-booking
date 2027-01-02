import type { NestExpressApplication } from '@nestjs/platform-express';
import { DataSource } from 'typeorm';
import { createApp } from './support/create-app.js';
import { createRailwayWithTrips } from './support/railway.js';
import { signIn, type TestUser } from './support/users.js';

const chair = { seatClass: 'shovan_chair', fullFarePaisa: 34_500 };
const snigdha = { seatClass: 'snigdha', fullFarePaisa: 65_600 };

describe('Fares (e2e)', () => {
  let app: NestExpressApplication;
  let admin: TestUser;
  let railway: Awaited<ReturnType<typeof createRailwayWithTrips>>;
  let path: string;

  beforeAll(async () => {
    app = await createApp();
    admin = await signIn(app, 'admin');
    railway = await createRailwayWithTrips(app);
    path = `/admin/routes/${railway.route.id}/fares`;
  });
  afterAll(() => app.close());

  it('saves one fare for each class, and replaces them', async () => {
    await admin
      .send('put', path, { fares: [snigdha, chair] })
      .expect(200, [chair, snigdha]);
    await admin.send('get', path).expect(200, [chair, snigdha]);
    await admin.send('put', path, { fares: [chair] }).expect(200, [chair]);
    await admin.send('put', path, { fares: [] }).expect(200, []);
  });

  it.each([
    ['a class twice', [chair, chair]],
    ['part of a Taka', [{ ...chair, fullFarePaisa: 34_550 }]],
    ['zero', [{ ...chair, fullFarePaisa: 0 }]],
    ['a fraction', [{ ...chair, fullFarePaisa: 100.5 }]],
    ['an unknown class', [{ ...chair, seatClass: 'roof' }]],
    ['nothing', [null]],
  ])('rejects %s', async (_name, fares) => {
    await admin.send('put', path, { fares }).expect(400);
  });

  it('returns 404 for an unknown route', async () => {
    const unknown = '/admin/routes/999999/fares';
    await admin.send('get', unknown).expect(404);
    await admin.send('put', unknown, { fares: [chair] }).expect(404);
  });

  it('does not change the price of a seat that is already sold', async () => {
    const db = app.get(DataSource);
    const [sold] = await db.query(
      `INSERT INTO seat_reservations
         (trip_id, seat_id, from_seq, to_seq, status, fare_paisa)
       VALUES ($2, $1, 1, 2, 'confirmed', 34500) RETURNING id`,
      [railway.train.coaches[0].seats[0].id, railway.trips[0].id],
    );
    await admin
      .send('put', path, { fares: [{ ...chair, fullFarePaisa: 50_000 }] })
      .expect(200);
    const [{ fare_paisa }] = await db.query(
      'SELECT fare_paisa FROM seat_reservations WHERE id = $1',
      [sold.id],
    );
    expect(fare_paisa).toBe(34_500);
  });
});
