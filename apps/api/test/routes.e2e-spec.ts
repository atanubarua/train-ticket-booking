import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { createApp } from './support/create-app.js';
import { signIn, type TestUser } from './support/users.js';

describe('Stations and routes (e2e)', () => {
  let app: NestExpressApplication;
  let admin: TestUser;
  let stations: { id: number; code: string }[];
  let count = 0;

  const newStation = (code = `TEST_${++count}`) => ({
    code,
    nameEn: 'Test',
    nameBn: 'পরীক্ষা',
  });
  const stops = () => [
    {
      stationId: stations[2].id,
      arrivalMinute: 0,
      departureMinute: 0,
      chargeableKm: 0,
    },
    {
      stationId: stations[0].id,
      arrivalMinute: 60,
      departureMinute: 63,
      chargeableKm: 70,
    },
    {
      stationId: stations[1].id,
      arrivalMinute: 200,
      departureMinute: 200,
      chargeableKm: 190,
    },
  ];
  const newRoute = () => ({ name: `Route ${++count}`, stops: stops() });

  beforeAll(async () => {
    app = await createApp();
    admin = await signIn(app, 'admin');
    stations = [];
    for (let i = 0; i < 3; i++) {
      const { body } = await admin
        .send('post', '/admin/stations', newStation())
        .expect(201);
      stations.push(body);
    }
  });
  afterAll(() => app.close());

  describe('stations', () => {
    it('shows stations to everyone', async () => {
      const { body } = await request(app.getHttpServer())
        .get('/stations')
        .expect(200);
      expect(body).toContainEqual(stations[0]);
      expect(stations[0]).toMatchObject({ nameBn: 'পরীক্ষা' });
    });

    it('lets only admins change them', async () => {
      const passenger = await signIn(app);
      await passenger.send('post', '/admin/stations', newStation()).expect(403);
      await passenger.send('get', '/admin/routes').expect(403);
    });

    it('edits and deletes a station', async () => {
      const { body } = await admin
        .send('post', '/admin/stations', newStation())
        .expect(201);
      const changed = newStation();
      await admin
        .send('put', `/admin/stations/${body.id}`, changed)
        .expect(200, { id: body.id, ...changed });
      await admin.send('delete', `/admin/stations/${body.id}`).expect(204);
      await admin.send('delete', `/admin/stations/${body.id}`).expect(404);
      await admin
        .send('put', `/admin/stations/${body.id}`, changed)
        .expect(404);
    });

    it('rejects a code that is taken', async () => {
      const { body } = await admin
        .send('post', '/admin/stations', newStation(stations[0].code))
        .expect(409);
      expect(body.code).toBe('STATION_CODE_TAKEN');
    });

    it.each(['abc', '1.5', '99999999999'])('rejects the ID %s', async (id) => {
      await admin.send('delete', `/admin/stations/${id}`).expect(400);
    });
  });

  describe('routes', () => {
    it('creates a route and reads it back in order', async () => {
      const route = newRoute();
      const { body } = await admin
        .send('post', '/admin/routes', route)
        .expect(201);
      const read = await admin
        .send('get', `/admin/routes/${body.id}`)
        .expect(200);
      expect(read.body).toEqual(body);
      expect(read.body.name).toBe(route.name);
      expect(
        read.body.stops.map(({ station, seq: _seq, ...rest }: any) => ({
          stationId: station.id,
          ...rest,
        })),
      ).toEqual(route.stops);
      expect(read.body.stops.map(({ seq }: any) => seq)).toEqual([1, 2, 3]);
    });

    it('replaces the stops when a route is edited', async () => {
      const { body } = await admin
        .send('post', '/admin/routes', newRoute())
        .expect(201);
      const changed = newRoute();
      changed.stops.splice(1, 1);
      const edited = await admin
        .send('put', `/admin/routes/${body.id}`, changed)
        .expect(200);
      expect(edited.body.stops).toHaveLength(2);
      await admin.send('put', '/admin/routes/999999', changed).expect(404);
    });

    it('rejects repeated stations and times that go backwards', async () => {
      const route = newRoute();
      route.stops[1].stationId = route.stops[0].stationId;
      route.stops[2].arrivalMinute = 10;
      route.stops[2].departureMinute = 10;
      const { body } = await admin
        .send('post', '/admin/routes', route)
        .expect(400);
      expect(body.details.map(({ field }: any) => field)).toEqual([
        'stops.1.stationId',
        'stops.2.arrivalMinute',
      ]);
    });

    it('needs two stops, and stations that exist', async () => {
      const route = newRoute();
      await admin
        .send('post', '/admin/routes', { ...route, stops: [route.stops[0]] })
        .expect(400);
      route.stops[1].stationId = 999_999;
      const { body } = await admin
        .send('post', '/admin/routes', route)
        .expect(400);
      expect(body.code).toBe('STATION_NOT_FOUND');
      const list = await admin.send('get', '/admin/routes').expect(200);
      expect(list.body.map(({ name }: any) => name)).not.toContain(route.name);
    });

    it('keeps a station that a route uses', async () => {
      const { body: route } = await admin
        .send('post', '/admin/routes', newRoute())
        .expect(201);
      const { body } = await admin
        .send('delete', `/admin/stations/${stations[0].id}`)
        .expect(409);
      expect(body.code).toBe('STATION_IN_USE');
      await admin.send('delete', `/admin/routes/${route.id}`).expect(204);
      await admin.send('get', `/admin/routes/${route.id}`).expect(404);
    });
  });
});
