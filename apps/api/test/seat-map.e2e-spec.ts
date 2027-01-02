import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { FaresService } from '../src/fares/fares.service.js';
import { createApp } from './support/create-app.js';
import { createRailwayWithTrips } from './support/railway.js';

describe('Seat map (e2e)', () => {
  let app: NestExpressApplication;
  let tripId: number;
  let chairs: { id: number; number: number }[];
  let dhaka: number, cumilla: number, chattogram: number;

  beforeAll(async () => {
    app = await createApp();
    const { stations, route, train, trips } = await createRailwayWithTrips(app);
    [dhaka, , cumilla, , chattogram] = stations.map(({ id }) => id);
    tripId = trips[1].id;
    chairs = train.coaches[0].seats;
    await app.get(FaresService).save(route.id, {
      fares: [
        { seatClass: 'shovan_chair', fullFarePaisa: 34_500 },
        { seatClass: 'snigdha', fullFarePaisa: 65_600 },
      ],
    });
    // Dhaka to Cumilla.
    await app.get(DataSource).query(
      `INSERT INTO seat_reservations
         (trip_id, seat_id, from_seq, to_seq, status, fare_paisa)
       VALUES ($1, $2, 1, 3, 'confirmed', 100), ($1, $3, 1, 3, 'held', 100),
         ($1, $4, 1, 3, 'cancelled', 100)`,
      [tripId, chairs[0].id, chairs[1].id, chairs[2].id],
    );
  });
  afterAll(() => app.close());

  const seats = (query: object, trip = tripId) =>
    request(app.getHttpServer()).get(`/trips/${trip}/seats`).query(query);

  it('shows every seat and nothing about the people who have them', async () => {
    const { body } = await seats({
      from: dhaka,
      to: cumilla,
      seatClass: 'shovan_chair',
    }).expect(200);
    // An exact match, so a new field cannot show who has a seat.
    expect(body).toEqual([
      {
        code: 'KA',
        seatClass: 'shovan_chair',
        farePaisa: 20_500,
        seats: chairs.map(({ id, number }) => ({
          id,
          number,
          free: number > 2,
        })),
      },
    ]);
  });

  it('shows a seat sold from Dhaka to Cumilla as free from Cumilla', async () => {
    const free = async (from: number, to: number) => {
      const { body } = await seats({ from, to }).expect(200);
      return body[0].seats.map(({ free }: { free: boolean }) => free);
    };
    expect(await free(cumilla, chattogram)).toEqual([true, true, true, true]);
    expect(await free(dhaka, chattogram)).toEqual([false, false, true, true]);
  });

  it('shows all classes unless one is chosen', async () => {
    const { body } = await seats({ from: dhaka, to: cumilla }).expect(200);
    expect(body.map(({ code }: { code: string }) => code)).toEqual([
      'KA',
      'KHA',
    ]);
  });

  it('rejects a journey that the trip does not make', async () => {
    for (const query of [
      { from: cumilla, to: dhaka },
      { from: dhaka, to: dhaka },
      { from: dhaka, to: 2_000_000_000 },
    ]) {
      const { body } = await seats(query).expect(400);
      expect(body.code).toBe('NOT_ON_ROUTE');
    }
    const { body } = await seats(
      { from: dhaka, to: cumilla },
      2_000_000_000,
    ).expect(404);
    expect(body.code).toBe('TRIP_NOT_FOUND');
  });
});
