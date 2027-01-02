import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import type { EntityManager, Repository } from 'typeorm';
import { AppError } from '../common/app-error.js';
import {
  isForeignKeyViolation,
  isUniqueViolation,
} from '../database/errors.js';
import { Coach, Seat, Train } from './train.entity.js';
import type {
  AddCoachDto,
  AddTrainDto,
  EditTrainDto,
  TrainResponse,
  TrainSummaryResponse,
} from './trains.dto.js';

@Injectable()
export class TrainsService {
  constructor(
    @InjectRepository(Train) private readonly trains: Repository<Train>,
  ) {}

  async list(): Promise<TrainSummaryResponse[]> {
    const trains = await this.trains.find({
      relations: { route: true },
      order: { number: 'ASC' },
    });
    return trains.map(toSummary);
  }

  async get(id: number): Promise<TrainResponse> {
    const train = await this.trains.findOne({
      where: { id },
      relations: { route: true, coaches: { seats: true } },
      order: { coaches: { code: 'ASC', seats: { number: 'ASC' } } },
    });
    if (!train) throw trainNotFound();
    return {
      ...toSummary(train),
      coaches: train.coaches.map(({ id, code, seatClass, seats }) => ({
        id,
        code,
        seatClass,
        seats: seats.map(({ id, number }) => ({ id, number })),
      })),
    };
  }

  /** Saves the train with all its coaches and seats, or nothing. */
  async add({ coaches, ...details }: AddTrainDto): Promise<TrainResponse> {
    const id = await this.save(async (manager) => {
      const train = await manager.save(manager.create(Train, details));
      for (const coach of coaches) await insertCoach(manager, train.id, coach);
      return train.id;
    });
    return this.get(id);
  }

  /** Trips that already exist keep their old times. */
  async edit(id: number, details: EditTrainDto): Promise<TrainResponse> {
    await this.save(async (manager) => {
      const { affected } = await manager.update(Train, id, { ...details });
      if (!affected) throw trainNotFound();
    });
    return this.get(id);
  }

  async remove(id: number): Promise<void> {
    await this.removeRow(Train, id, 'TRAIN_NOT_FOUND', 'train');
  }

  async addCoach(trainId: number, coach: AddCoachDto): Promise<TrainResponse> {
    await this.save(async (manager) => {
      if (!(await manager.existsBy(Train, { id: trainId }))) {
        throw trainNotFound();
      }
      await insertCoach(manager, trainId, coach);
    });
    return this.get(trainId);
  }

  async removeCoach(id: number): Promise<void> {
    await this.removeRow(Coach, id, 'COACH_NOT_FOUND', 'coach');
  }

  async removeSeat(id: number): Promise<void> {
    await this.removeRow(Seat, id, 'SEAT_NOT_FOUND', 'seat');
  }

  private async removeRow(
    entity: typeof Train | typeof Coach | typeof Seat,
    id: number,
    notFoundCode: string,
    name: string,
  ): Promise<void> {
    const { affected } = await this.trains.manager
      .delete(entity, id)
      .catch((error) => {
        if (!isForeignKeyViolation(error)) throw error;
        throw new AppError(
          409,
          'HAS_RESERVATIONS',
          `This ${name} has reservations, so it cannot be deleted`,
        );
      });
    if (!affected) {
      throw new AppError(404, notFoundCode, `This ${name} does not exist`);
    }
  }

  private save<T>(change: (manager: EntityManager) => Promise<T>): Promise<T> {
    return this.trains.manager.transaction(change).catch((error) => {
      if (isUniqueViolation(error, 'trains_number_unique')) {
        throw new AppError(
          409,
          'TRAIN_NUMBER_TAKEN',
          'Another train has this number',
        );
      }
      if (isUniqueViolation(error, 'coaches_code_unique')) {
        throw new AppError(
          409,
          'COACH_CODE_TAKEN',
          'This train already has a coach with this code',
        );
      }
      if (isForeignKeyViolation(error)) {
        throw new AppError(400, 'ROUTE_NOT_FOUND', 'The route does not exist');
      }
      throw error;
    });
  }
}

async function insertCoach(
  manager: EntityManager,
  trainId: number,
  { code, seatClass, seatCount }: AddCoachDto,
): Promise<void> {
  const coach = await manager.save(
    manager.create(Coach, { trainId, code, seatClass }),
  );
  await manager.query(
    'INSERT INTO seats (coach_id, number) SELECT $1, generate_series(1, $2::int)',
    [coach.id, seatCount],
  );
}

const trainNotFound = () =>
  new AppError(404, 'TRAIN_NOT_FOUND', 'This train does not exist');

const toSummary = (train: Train): TrainSummaryResponse => ({
  id: train.id,
  number: train.number,
  nameEn: train.nameEn,
  nameBn: train.nameBn,
  route: { id: train.route.id, name: train.route.name },
  // PostgreSQL returns 07:45:00.
  departureTime: train.departureTime.slice(0, 5),
  weeklyOffDay: train.weeklyOffDay,
  zone: train.zone,
});
