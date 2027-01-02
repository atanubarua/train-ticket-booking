import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { loadRailway, loadUsers } from '../src/sample-data/load-sample-data.js';
import { SAMPLE_PASSWORD, USERS } from '../src/sample-data/sample-data.js';
import { TrainsService } from '../src/trains/trains.service.js';
import { RoutesService } from '../src/routes/routes.service.js';
import { createApp } from './support/create-app.js';

describe('Sample data (e2e)', () => {
  let app: NestExpressApplication;

  beforeAll(async () => {
    app = await createApp();
    await loadRailway(app);
    await loadUsers(app);
  });
  afterEach(() => vi.unstubAllEnvs());
  afterAll(() => app.close());

  const count = async () => {
    const [row] = await app.get(DataSource).query(
      `SELECT
         (SELECT count(*)::int FROM stations WHERE code IN ('DHAKA', 'FENI')) AS stations,
         (SELECT count(*)::int FROM routes WHERE name LIKE '%(sample)') AS routes,
         (SELECT count(*)::int FROM fares JOIN routes ON id = route_id
           WHERE name LIKE '%(sample)') AS fares,
         (SELECT count(*)::int FROM seats JOIN coaches c ON c.id = coach_id
           JOIN trains t ON t.id = train_id WHERE t.number IN (704, 742)) AS seats,
         (SELECT count(*)::int FROM users WHERE name LIKE 'Sample %'
           AND email = ANY($1)) AS users`,
      [USERS.map(({ email }) => email)],
    );
    return row;
  };

  it('adds two trains, and nothing more when it runs again', async () => {
    const expected = { stations: 2, routes: 2, fares: 6, seats: 400, users: 3 };
    expect(await count()).toEqual(expected);
    await loadRailway(app);
    await loadUsers(app);
    expect(await count()).toEqual(expected);
  });

  it('gives Mahanagar Provati 11 stops by day, and Turna a night journey', async () => {
    const trains = await app.get(TrainsService).list();
    const day = trains.find(({ number }) => number === 704)!;
    const night = trains.find(({ number }) => number === 742)!;
    expect(day).toMatchObject({
      nameEn: 'Mahanagar Provati',
      departureTime: '07:45',
    });
    const { stops } = await app.get(RoutesService).get(day.route.id);
    expect(stops).toHaveLength(11);

    expect(night).toMatchObject({ nameEn: 'Turna', departureTime: '23:15' });
    const nightRoute = await app.get(RoutesService).get(night.route.id);
    // 23:15 is 45 minutes before midnight.
    expect(nightRoute.stops.at(-1)!.arrivalMinute).toBeGreaterThan(45);
  });

  it.each(USERS)('lets $email log in as $role', async ({ email, role }) => {
    const { body } = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email, password: SAMPLE_PASSWORD })
      .expect(200);
    expect(body.user.role).toBe(role);
  });

  it('refuses to create the users in production', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    await expect(loadUsers(app)).rejects.toThrow('production');
  });
});
