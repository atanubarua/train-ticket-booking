import type { INestApplicationContext } from '@nestjs/common';
import { hash } from '@node-rs/argon2';
import { DataSource } from 'typeorm';
import { FaresService } from '../fares/fares.service.js';
import { RoutesService } from '../routes/routes.service.js';
import { StationsService } from '../stations/stations.service.js';
import { TrainsService } from '../trains/trains.service.js';
import { User } from '../users/user.entity.js';
import {
  FARES,
  SAMPLE_PASSWORD,
  STATIONS,
  TRAINS,
  USERS,
} from './sample-data.js';

/**
 * Adds what is missing and leaves everything else as it is, so it can run many
 * times. It does not undo changes that someone made to the sample data.
 */
export async function loadRailway(app: INestApplicationContext): Promise<void> {
  const stations = app.get(StationsService);
  const routes = app.get(RoutesService);
  const trains = app.get(TrainsService);
  const fares = app.get(FaresService);

  const stationIds = new Map(
    (await stations.list()).map(({ code, id }) => [code, id]),
  );
  for (const [code, [nameEn, nameBn]] of Object.entries(STATIONS)) {
    if (stationIds.has(code)) continue;
    const { id } = await stations.add({ code, nameEn, nameBn });
    stationIds.set(code, id);
  }

  const savedRoutes = await routes.list();
  const savedTrains = await trains.list();
  for (const { routeName, stops, ...train } of TRAINS) {
    const route =
      savedRoutes.find(({ name }) => name === routeName) ??
      (await routes.add({
        name: routeName,
        stops: stops.map(
          ([code, arrivalMinute, departureMinute, chargeableKm]) => ({
            stationId: stationIds.get(code)!,
            arrivalMinute,
            departureMinute,
            chargeableKm,
          }),
        ),
      }));
    if ((await fares.list(route.id)).length === 0) {
      await fares.save(route.id, { fares: FARES });
    }
    if (!savedTrains.some(({ number }) => number === train.number)) {
      await trains.add({ ...train, routeId: route.id });
    }
  }
}

/** Everyone can read the password of these users, so production refuses them. */
export async function loadUsers(app: INestApplicationContext): Promise<void> {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Sample users cannot be created in production');
  }
  const passwordHash = await hash(SAMPLE_PASSWORD);
  await app
    .get(DataSource)
    .createQueryBuilder()
    .insert()
    .into(User)
    .values(
      USERS.map((user) => ({ ...user, phone: '+8801700000000', passwordHash })),
    )
    .orIgnore()
    .execute();
}
