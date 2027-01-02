import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { FaresService } from '../src/fares/fares.service.js';
import { loadRailway } from '../src/sample-data/load-sample-data.js';
import { StationsService } from '../src/stations/stations.service.js';
import { JourneysService } from '../src/trips/journeys.service.js';
import { TripsService } from '../src/trips/trips.service.js';
import { createApp } from './support/create-app.js';
import { createRailwayWithTrips } from './support/railway.js';

describe('Search (e2e)', () => {
  let app: NestExpressApplication;
  let railway: Awaited<ReturnType<typeof createRailwayWithTrips>>;
  let dhaka: number, bhairab: number, cumilla: number, chattogram: number;
  // Tomorrow, so the train has not left yet.
  let trip: (typeof railway.trips)[number];

  beforeAll(async () => {
    app = await createApp();
    railway = await createRailwayWithTrips(app);
    [dhaka, bhairab, cumilla, , chattogram] = railway.stations.map(
      ({ id }) => id,
    );
    trip = railway.trips[1];
    await app.get(FaresService).save(railway.route.id, {
      fares: [
        { seatClass: 'shovan_chair', fullFarePaisa: 34_500 },
        { seatClass: 'snigdha', fullFarePaisa: 65_600 },
        // The train has no seats in this class.
        { seatClass: 'ac_seat', fullFarePaisa: 90_000 },
      ],
    });
  });
  afterAll(() => app.close());

  const search = async (from: number, to: number, extra: object = {}) => {
    const { body } = await request(app.getHttpServer())
      .get('/trips')
      .query({ from, to, date: trip.serviceDate, ...extra })
      .expect(200);
    return body;
  };

  it('shows times, fares and free seats without a login', async () => {
    const [found, ...others] = await search(dhaka, cumilla);
    expect(others).toEqual([]);
    const { number, nameEn, nameBn } = railway.train;
    expect(found).toEqual({
      id: trip.id,
      train: { number, nameEn, nameBn },
      from: railway.stations[0],
      to: railway.stations[2],
      departsAt: `${trip.serviceDate}T07:45:00+06:00`,
      arrivesAt: `${trip.serviceDate}T11:05:00+06:00`,
      saleOpensAt: expect.stringMatching(/T14:00:00\+06:00$/),
      // 190 of 320 km, rounded up to a whole Taka.
      classes: [
        { seatClass: 'shovan_chair', farePaisa: 20_500, freeSeats: 4 },
        { seatClass: 'snigdha', farePaisa: 39_000, freeSeats: 2 },
      ],
    });
  });

  it('can show one class', async () => {
    const [found] = await search(dhaka, cumilla, { seatClass: 'snigdha' });
    expect(found.classes).toHaveLength(1);
    expect(found.classes[0].seatClass).toBe('snigdha');
  });

  it('finds nothing in the wrong direction or for one station', async () => {
    expect(await search(cumilla, dhaka)).toEqual([]);
    expect(await search(dhaka, dhaka)).toEqual([]);
  });

  it('counts a seat as taken only on the part that is sold', async () => {
    const [first, second, third] = railway.train.coaches[0].seats;
    const reserve = (seat: number, from: number, to: number, status: string) =>
      app.get(DataSource).query(
        `INSERT INTO seat_reservations
           (trip_id, seat_id, from_seq, to_seq, status, fare_paisa)
         VALUES ($1, $2, $3, $4, $5, 100)`,
        [trip.id, seat, from, to, status],
      );
    // One seat sold twice, one held, and one that is free again.
    await reserve(first.id, 1, 2, 'confirmed');
    await reserve(first.id, 2, 3, 'confirmed');
    await reserve(second.id, 1, 3, 'held');
    await reserve(third.id, 1, 5, 'expired');

    const free = async (from: number, to: number) =>
      (await search(from, to, { seatClass: 'shovan_chair' }))[0].classes[0]
        .freeSeats;
    expect(await free(dhaka, chattogram)).toBe(2);
    expect(await free(bhairab, cumilla)).toBe(2);
    expect(await free(cumilla, chattogram)).toBe(4);
  });

  it('hides a trip after it has left the boarding station', async () => {
    const query = { to: chattogram, date: trip.serviceDate };
    const at = (time: string) =>
      new Date(`${trip.serviceDate}T${time}:00+06:00`);
    const journeys = app.get(JourneysService);
    // It leaves Dhaka at 07:45 and Bhairab Bazar at 09:18.
    const find = (from: number, time: string) =>
      journeys.search({ ...query, from }, at(time));
    expect(await find(dhaka, '07:44')).toHaveLength(1);
    expect(await find(dhaka, '07:45')).toHaveLength(0);
    expect(await find(bhairab, '09:17')).toHaveLength(1);
    expect(await find(bhairab, '09:18')).toHaveLength(0);
  });

  it('finds Turna from Bhairab Bazar on the date after it leaves Dhaka', async () => {
    await loadRailway(app);
    const now = new Date('2031-01-01T12:00:00+06:00');
    await app.get(TripsService).createUpcoming(now);
    const stations = await app.get(StationsService).list();
    const id = (code: string) =>
      stations.find((station) => station.code === code)!.id;
    const turna = async (from: string, date: string) => {
      const trips = await app
        .get(JourneysService)
        .search({ from: id(from), to: id('CHATTOGRAM'), date }, now);
      return trips.find(({ train }) => train.number === 742);
    };
    const fromDhaka = await turna('DHAKA', '2031-01-01');
    const fromBhairab = await turna('BHAIRAB_BAZAR', '2031-01-02');
    expect(fromDhaka!.departsAt).toBe('2031-01-01T23:15:00+06:00');
    expect(fromBhairab!.departsAt).toBe('2031-01-02T00:53:00+06:00');
    expect(fromBhairab!.id).toBe(fromDhaka!.id);
    // On the first day, no Turna has reached Bhairab Bazar yet.
    expect(await turna('BHAIRAB_BAZAR', '2031-01-01')).toBeUndefined();
  });

  it.each([
    ['from', ''],
    ['from', 'dhaka'],
    ['to', '99999999999'],
    ['date', '2027-02-30'],
    ['date', '0000-01-01'],
    ['date', '2027-01-01T00:00'],
    ['seatClass', 'roof'],
    ['extra', '1'],
  ])('rejects %s=%s', async (field, value) => {
    const { body } = await request(app.getHttpServer())
      .get('/trips')
      .query({ from: 1, to: 2, date: '2027-01-31', [field]: value })
      .expect(400);
    expect(body.details[0].field).toBe(field);
  });
});
