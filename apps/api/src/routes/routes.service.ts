import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import type { EntityManager, Repository } from 'typeorm';
import { AppError } from '../common/app-error.js';
import {
  isForeignKeyViolation,
  isUniqueViolation,
} from '../database/errors.js';
import { checkStops } from './check-stops.js';
import { Route, RouteStop } from './route.entity.js';
import type {
  RouteResponse,
  RouteStopDto,
  RouteSummaryResponse,
  SaveRouteDto,
} from './routes.dto.js';

@Injectable()
export class RoutesService {
  constructor(
    @InjectRepository(Route) private readonly routes: Repository<Route>,
  ) {}

  list(): Promise<RouteSummaryResponse[]> {
    return this.routes.find({ order: { name: 'ASC' } });
  }

  async get(id: number): Promise<RouteResponse> {
    const route = await this.routes.findOne({
      where: { id },
      relations: { stops: { station: true } },
      order: { stops: { seq: 'ASC' } },
    });
    if (!route) throw routeNotFound();
    return {
      id: route.id,
      name: route.name,
      stops: route.stops.map((stop) => ({
        seq: stop.seq,
        station: stop.station,
        arrivalMinute: stop.arrivalMinute,
        departureMinute: stop.departureMinute,
        chargeableKm: stop.chargeableKm,
      })),
    };
  }

  async add({ name, stops }: SaveRouteDto): Promise<RouteResponse> {
    rejectBadStops(stops);
    const id = await this.save(async (manager) => {
      const route = await manager.save(manager.create(Route, { name }));
      await insertStops(manager, route.id, stops);
      return route.id;
    });
    return this.get(id);
  }

  async edit(
    id: number,
    { name, stops }: SaveRouteDto,
  ): Promise<RouteResponse> {
    rejectBadStops(stops);
    await this.save(async (manager) => {
      // The update also locks the route, so two edits cannot mix their stops.
      const { affected } = await manager.update(Route, id, { name });
      if (!affected) throw routeNotFound();
      await manager.delete(RouteStop, { routeId: id });
      await insertStops(manager, id, stops);
    });
    return this.get(id);
  }

  async remove(id: number): Promise<void> {
    const { affected } = await this.routes.delete(id).catch((error) => {
      if (!isForeignKeyViolation(error)) throw error;
      throw new AppError(
        409,
        'ROUTE_IN_USE',
        'A train or a trip uses this route',
      );
    });
    if (!affected) throw routeNotFound();
  }

  private save<T>(change: (manager: EntityManager) => Promise<T>): Promise<T> {
    return this.routes.manager.transaction(change).catch((error) => {
      if (isUniqueViolation(error, 'routes_name_unique')) {
        throw new AppError(409, 'ROUTE_NAME_TAKEN', 'This name is taken');
      }
      if (isForeignKeyViolation(error)) {
        throw new AppError(
          400,
          'STATION_NOT_FOUND',
          'One of the stations does not exist',
        );
      }
      throw error;
    });
  }
}

const routeNotFound = () =>
  new AppError(404, 'ROUTE_NOT_FOUND', 'This route does not exist');

function rejectBadStops(stops: RouteStopDto[]): void {
  const errors = checkStops(stops);
  if (errors.length > 0) {
    throw new AppError(
      400,
      'VALIDATION_FAILED',
      'Some fields are not valid',
      errors,
    );
  }
}

const insertStops = (
  manager: EntityManager,
  routeId: number,
  stops: RouteStopDto[],
) =>
  manager.insert(
    RouteStop,
    stops.map((stop, index) => ({ ...stop, routeId, seq: index + 1 })),
  );
