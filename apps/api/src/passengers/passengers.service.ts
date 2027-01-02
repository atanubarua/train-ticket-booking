import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import type { Repository } from 'typeorm';
import { AppError } from '../common/app-error.js';
import type { PassengerResponse, SavePassengerDto } from './passengers.dto.js';
import { SavedPassenger } from './saved-passenger.entity.js';

const MAX_PASSENGERS = 50;

/** Every query includes the user, so nobody can reach another user's list. */
@Injectable()
export class PassengersService {
  constructor(
    @InjectRepository(SavedPassenger)
    private readonly passengers: Repository<SavedPassenger>,
  ) {}

  async list(userId: string): Promise<PassengerResponse[]> {
    const passengers = await this.passengers.find({
      where: { userId },
      order: { name: 'ASC', id: 'ASC' },
    });
    return passengers.map(toResponse);
  }

  async add(
    userId: string,
    details: SavePassengerDto,
  ): Promise<PassengerResponse> {
    if ((await this.passengers.countBy({ userId })) >= MAX_PASSENGERS) {
      throw new AppError(
        409,
        'TOO_MANY_PASSENGERS',
        `You can save up to ${MAX_PASSENGERS} passengers`,
      );
    }
    const passenger = this.passengers.create({ ...details, userId });
    return toResponse(await this.passengers.save(passenger));
  }

  async edit(
    userId: string,
    id: string,
    details: SavePassengerDto,
  ): Promise<PassengerResponse> {
    const { affected } = await this.passengers.update(
      { id, userId },
      { name: details.name, sampleId: details.sampleId },
    );
    if (!affected) throw notFound();
    return { id, name: details.name, sampleId: details.sampleId };
  }

  async remove(userId: string, id: string): Promise<void> {
    const { affected } = await this.passengers.delete({ id, userId });
    if (!affected) throw notFound();
  }
}

const notFound = () =>
  new AppError(404, 'PASSENGER_NOT_FOUND', 'This passenger does not exist');

const toResponse = ({
  id,
  name,
  sampleId,
}: SavedPassenger): PassengerResponse => ({ id, name, sampleId });
