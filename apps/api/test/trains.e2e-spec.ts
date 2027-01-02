import type { NestExpressApplication } from '@nestjs/platform-express';
import { DataSource } from 'typeorm';
import { createApp } from './support/create-app.js';
import { createRailwayWithTrips } from './support/railway.js';
import { signIn, type TestUser } from './support/users.js';

describe('Trains (e2e)', () => {
  let app: NestExpressApplication;
  let admin: TestUser;
  let routeId: number;
  let tripId: number;
  let number = 1;

  const newTrain = () => ({
    number: ++number,
    nameEn: 'Sample Express',
    nameBn: 'নমুনা এক্সপ্রেস',
    routeId,
    departureTime: '23:30',
    weeklyOffDay: 'monday',
    zone: 'east',
  });
  const coaches = [
    { code: 'KHA', seatClass: 'ac_seat', seatCount: 2 },
    { code: 'KA', seatClass: 'shovan_chair', seatCount: 60 },
  ];
  const add = async () =>
    (
      await admin
        .send('post', '/admin/trains', { ...newTrain(), coaches })
        .expect(201)
    ).body;

  beforeAll(async () => {
    app = await createApp();
    admin = await signIn(app, 'admin');
    const railway = await createRailwayWithTrips(app);
    routeId = railway.route.id;
    tripId = railway.trips[0].id;
  });
  afterAll(() => app.close());

  it('creates a train with all coaches and seats', async () => {
    const details = newTrain();
    const { body } = await admin
      .send('post', '/admin/trains', { ...details, coaches })
      .expect(201);
    const { routeId: _id, ...expected } = details;
    expect(body).toMatchObject({ ...expected, route: { id: routeId } });
    expect(body.coaches.map(({ code }: any) => code)).toEqual(['KA', 'KHA']);
    expect(body.coaches[0].seats.map(({ number }: any) => number)).toEqual(
      Array.from({ length: 60 }, (_, index) => index + 1),
    );
    await admin.send('get', `/admin/trains/${body.id}`).expect(200, body);
    const list = await admin.send('get', '/admin/trains').expect(200);
    expect(list.body.map(({ id }: any) => id)).toContain(body.id);
  });

  it('accepts a train that runs every day', async () => {
    const { body } = await admin
      .send('post', '/admin/trains', {
        ...newTrain(),
        weeklyOffDay: null,
        coaches: [],
      })
      .expect(201);
    expect(body.weeklyOffDay).toBeNull();
  });

  it.each([
    ['departureTime', '24:00'],
    ['departureTime', '7:45'],
    ['weeklyOffDay', 'someday'],
    ['weeklyOffDay', undefined],
    ['zone', 'north'],
    ['number', 0],
  ])('rejects %s: %s', async (field, value) => {
    const { body } = await admin
      .send('post', '/admin/trains', {
        ...newTrain(),
        coaches,
        [field]: value,
      })
      .expect(400);
    expect(body.details[0].field).toBe(field);
  });

  it('saves nothing when one coach is wrong', async () => {
    const train = newTrain();
    const { body } = await admin
      .send('post', '/admin/trains', {
        ...train,
        coaches: [coaches[0], coaches[0]],
      })
      .expect(409);
    expect(body.code).toBe('COACH_CODE_TAKEN');
    const list = await admin.send('get', '/admin/trains').expect(200);
    expect(list.body.map((item: any) => item.number)).not.toContain(
      train.number,
    );
  });

  it('rejects a taken number and an unknown route', async () => {
    const train = await add();
    const taken = await admin
      .send('post', '/admin/trains', {
        ...newTrain(),
        number: train.number,
        coaches,
      })
      .expect(409);
    expect(taken.body.code).toBe('TRAIN_NUMBER_TAKEN');
    const unknown = await admin
      .send('post', '/admin/trains', {
        ...newTrain(),
        routeId: 999_999,
        coaches,
      })
      .expect(400);
    expect(unknown.body.code).toBe('ROUTE_NOT_FOUND');
  });

  it('edits a train, and adds and deletes coaches', async () => {
    const train = await add();
    const changed = { ...newTrain(), departureTime: '06:15' };
    const edited = await admin
      .send('put', `/admin/trains/${train.id}`, changed)
      .expect(200);
    expect(edited.body.departureTime).toBe('06:15');
    expect(edited.body.coaches).toEqual(train.coaches);

    const added = await admin
      .send('post', `/admin/trains/${train.id}/coaches`, {
        code: 'GA',
        seatClass: 'snigdha',
        seatCount: 3,
      })
      .expect(201);
    expect(added.body.coaches).toHaveLength(3);
    await admin
      .send('delete', `/admin/coaches/${train.coaches[0].id}`)
      .expect(204);
    await admin.send('delete', `/admin/trains/${train.id}`).expect(204);
    await admin.send('get', `/admin/trains/${train.id}`).expect(404);
    await admin
      .send('post', `/admin/trains/${train.id}/coaches`, coaches[0])
      .expect(404);
  });

  it('keeps a route that a train uses', async () => {
    const { body } = await admin
      .send('delete', `/admin/routes/${routeId}`)
      .expect(409);
    expect(body.code).toBe('ROUTE_IN_USE');
  });

  it('keeps a seat that has reservations', async () => {
    const train = await add();
    const [used, free] = train.coaches[0].seats;
    await app.get(DataSource).query(
      `INSERT INTO seat_reservations (trip_id, seat_id, from_seq, to_seq, status, fare_paisa)
       VALUES ($1, $2, 1, 2, 'cancelled', 100)`,
      [tripId, used.id],
    );
    for (const path of [
      `seats/${used.id}`,
      `coaches/${train.coaches[0].id}`,
      `trains/${train.id}`,
    ]) {
      const { body } = await admin.send('delete', `/admin/${path}`).expect(409);
      expect(body.code).toBe('HAS_RESERVATIONS');
    }
    await admin.send('delete', `/admin/seats/${free.id}`).expect(204);
    await admin.send('delete', `/admin/seats/${free.id}`).expect(404);
  });
});
