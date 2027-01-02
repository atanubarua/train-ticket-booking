import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { DataSource } from 'typeorm';
import { RoutesService } from '../src/routes/routes.service.js';
import { ServerModule } from '../src/server.module.js';
import { Trip } from '../src/trips/trip.entity.js';
import { TripsService } from '../src/trips/trips.service.js';
import { createApp } from './support/create-app.js';
import { createRailway, createRailwayWithTrips } from './support/railway.js';

// 1 January 2030 is a Tuesday.
const NOON = new Date('2030-01-01T12:00:00+06:00');

describe('Trips (e2e)', () => {
  let app: NestExpressApplication;
  let trips: TripsService;

  beforeAll(async () => {
    app = await createApp();
    trips = app.get(TripsService);
  });
  afterAll(() => app.close());

  const tripsOf = (trainId: number) =>
    app.get(DataSource).manager.find(Trip, {
      where: { trainId },
      relations: { stops: true },
      order: { serviceDate: 'ASC', stops: { seq: 'ASC' } },
    });

  it('creates 7 days with a copy of the stops, counting today', async () => {
    const railway = await createRailwayWithTrips(app, {}, NOON);
    expect(railway.trips.map(({ serviceDate }) => serviceDate)).toEqual([
      '2030-01-01',
      '2030-01-02',
      '2030-01-03',
      '2030-01-04',
      '2030-01-05',
      '2030-01-06',
      '2030-01-07',
    ]);
    const [{ stops }] = railway.trips;
    expect(stops.map(({ stationId }) => stationId)).toEqual(
      railway.stations.map(({ id }) => id),
    );
    expect(stops[1]).toMatchObject({
      seq: 2,
      arrivesAt: new Date('2030-01-01T09:15:00+06:00'),
      departsAt: new Date('2030-01-01T09:18:00+06:00'),
      chargeableKm: 90,
    });
  });

  it('skips the weekly off day', async () => {
    const { trips } = await createRailwayWithTrips(
      app,
      { weeklyOffDay: 'friday' },
      NOON,
    );
    const dates = trips.map(({ serviceDate }) => serviceDate);
    expect(dates).toHaveLength(6);
    expect(dates).not.toContain('2030-01-04');
  });

  it('starts a new day at midnight in Dhaka, not in UTC', async () => {
    const { train } = await createRailwayWithTrips(
      app,
      {},
      new Date('2030-01-01T23:59:59+06:00'),
    );
    expect((await tripsOf(train.id)).at(-1)!.serviceDate).toBe('2030-01-07');
    await trips.createUpcoming(new Date('2030-01-02T00:00:00+06:00'));
    const all = await tripsOf(train.id);
    expect(all).toHaveLength(8);
    expect(all.at(-1)!.serviceDate).toBe('2030-01-08');
  });

  it('gives stops after midnight the next date', async () => {
    const railway = await createRailwayWithTrips(
      app,
      { departureTime: '23:15', weeklyOffDay: 'wednesday' },
      NOON,
    );
    // It leaves on Tuesday, so Wednesday being off does not matter.
    const [{ serviceDate, stops }] = railway.trips;
    expect(serviceDate).toBe('2030-01-01');
    expect(stops[0].departsAt).toEqual(new Date('2030-01-01T23:15:00+06:00'));
    expect(stops[1].departsAt).toEqual(new Date('2030-01-02T00:48:00+06:00'));
    expect(stops[4].arrivesAt).toEqual(new Date('2030-01-02T05:05:00+06:00'));
  });

  it.each([
    ['east', '14:00'],
    ['west', '08:00'],
  ] as const)('opens sales in the %s zone at %s', async (zone, time) => {
    const { trips } = await createRailwayWithTrips(app, { zone }, NOON);
    // The last day of the window goes on sale today.
    expect(trips.at(-1)!.saleOpensAt).toEqual(
      new Date(`2030-01-01T${time}:00+06:00`),
    );
  });

  it('creates no duplicates when many instances run together', async () => {
    const { train } = await createRailway(app);
    const counts = await Promise.all(
      Array.from({ length: 8 }, () => trips.createUpcoming(NOON)),
    );
    expect(counts.reduce((a, b) => a + b)).toBeGreaterThanOrEqual(7);
    const all = await tripsOf(train.id);
    expect(all).toHaveLength(7);
    for (const { stops } of all) expect(stops).toHaveLength(5);
    expect(await trips.createUpcoming(NOON)).toBe(0);
  });

  it('does not change a trip when its route changes', async () => {
    const railway = await createRailwayWithTrips(app, {}, NOON);
    const { id, name, stops } = railway.route;
    await app.get(RoutesService).edit(id, {
      name,
      stops: [stops[0], stops[4]].map((stop, index) => ({
        stationId: stop.station.id,
        arrivalMinute: index * 100,
        departureMinute: index * 100,
        chargeableKm: index * 50,
      })),
    });
    await trips.createUpcoming(NOON);
    expect(await tripsOf(railway.train.id)).toEqual(railway.trips);

    await trips.createUpcoming(new Date('2030-01-02T12:00:00+06:00'));
    expect((await tripsOf(railway.train.id)).at(-1)!.stops).toHaveLength(2);
  });

  it('creates trips when the server starts', async () => {
    const { train } = await createRailway(app);
    const module = await Test.createTestingModule({
      imports: [ServerModule],
    }).compile();
    const server = await module.init();
    try {
      expect(await tripsOf(train.id)).toHaveLength(7);
    } finally {
      await server.close();
    }
  });
});
