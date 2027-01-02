import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import type { Repository } from 'typeorm';
import { AppError } from '../common/app-error.js';
import { Route } from '../routes/route.entity.js';
import { Fare } from './fare.entity.js';
import type { FareDto, SaveFaresDto } from './fares.dto.js';

@Injectable()
export class FaresService {
  constructor(
    @InjectRepository(Fare) private readonly fares: Repository<Fare>,
  ) {}

  async list(routeId: number): Promise<FareDto[]> {
    if (!(await this.fares.manager.existsBy(Route, { id: routeId }))) {
      throw routeNotFound();
    }
    return this.find(routeId);
  }

  /** Replaces all fares of a route. Seats that are already sold keep theirs. */
  async save(routeId: number, { fares }: SaveFaresDto): Promise<FareDto[]> {
    await this.fares.manager.transaction(async (manager) => {
      // The lock stops two admins from mixing their changes.
      const route = await manager.findOne(Route, {
        where: { id: routeId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!route) throw routeNotFound();
      await manager.delete(Fare, { routeId });
      await manager.insert(
        Fare,
        fares.map((fare) => ({ ...fare, routeId })),
      );
    });
    return this.find(routeId);
  }

  private async find(routeId: number): Promise<FareDto[]> {
    const fares = await this.fares.find({
      where: { routeId },
      order: { seatClass: 'ASC' },
    });
    return fares.map(({ seatClass, fullFarePaisa }) => ({
      seatClass,
      fullFarePaisa,
    }));
  }
}

const routeNotFound = () =>
  new AppError(404, 'ROUTE_NOT_FOUND', 'This route does not exist');
