import type { NestExpressApplication } from '@nestjs/platform-express';
import { DataSource } from 'typeorm';
import { RoutesService } from '../../src/routes/routes.service.js';
import type { StationResponse } from '../../src/stations/stations.dto.js';
import { StationsService } from '../../src/stations/stations.service.js';
import type { AddTrainDto } from '../../src/trains/trains.dto.js';
import { TrainsService } from '../../src/trains/trains.service.js';
import { Trip } from '../../src/trips/trip.entity.js';
import { TripsService } from '../../src/trips/trips.service.js';

let count = Math.floor(Math.random() * 40_000);

/** Stops of the test route: name, arrival, departure and chargeable km. */
const STOPS = [
  ['Dhaka', 0, 0, 0],
  ['Bhairab Bazar', 90, 93, 90],
  ['Cumilla', 200, 203, 190],
  ['Feni', 260, 263, 250],
  ['Chattogram', 350, 350, 320],
] as const;

/** Creates stations, a route and a train that no other test uses. */
export async function createRailway(
  app: NestExpressApplication,
  overrides: Partial<AddTrainDto> = {},
) {
  const id = ++count;
  const stations: StationResponse[] = [];
  for (const [name] of STOPS) {
    stations.push(
      await app.get(StationsService).add({
        code: `${name.toUpperCase().replace(' ', '_')}_${id}`,
        nameEn: name,
        nameBn: name,
      }),
    );
  }
  const route = await app.get(RoutesService).add({
    name: `Test route ${id}`,
    stops: STOPS.map(([, arrivalMinute, departureMinute, chargeableKm], i) => ({
      stationId: stations[i].id,
      arrivalMinute,
      departureMinute,
      chargeableKm,
    })),
  });
  const train = await app.get(TrainsService).add({
    number: 50_000 + id,
    nameEn: 'Test Express',
    nameBn: 'টেস্ট এক্সপ্রেস',
    routeId: route.id,
    departureTime: '07:45',
    weeklyOffDay: null,
    zone: 'east',
    coaches: [
      { code: 'KA', seatClass: 'shovan_chair', seatCount: 4 },
      { code: 'KHA', seatClass: 'snigdha', seatCount: 2 },
    ],
    ...overrides,
  });
  return { stations, route, train };
}

/** Also creates its trips. The first one is today. */
export async function createRailwayWithTrips(
  app: NestExpressApplication,
  overrides: Partial<AddTrainDto> = {},
  now = new Date(),
) {
  const railway = await createRailway(app, overrides);
  await app.get(TripsService).createUpcoming(now);
  const trips = await app.get(DataSource).manager.find(Trip, {
    where: { trainId: railway.train.id },
    relations: { stops: true },
    order: { serviceDate: 'ASC', stops: { seq: 'ASC' } },
  });
  return { ...railway, trips };
}
