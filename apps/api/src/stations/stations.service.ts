import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import type { Repository } from 'typeorm';
import { AppError } from '../common/app-error.js';
import {
  isForeignKeyViolation,
  isUniqueViolation,
} from '../database/errors.js';
import { Station } from './station.entity.js';
import type { SaveStationDto, StationResponse } from './stations.dto.js';

@Injectable()
export class StationsService {
  constructor(
    @InjectRepository(Station) private readonly stations: Repository<Station>,
  ) {}

  list(): Promise<StationResponse[]> {
    return this.stations.find({ order: { nameEn: 'ASC' } });
  }

  async add(details: SaveStationDto): Promise<StationResponse> {
    return this.stations
      .save(this.stations.create({ ...details }))
      .catch(rethrowTakenCode);
  }

  async edit(id: number, details: SaveStationDto): Promise<StationResponse> {
    const { affected } = await this.stations
      .update(id, { ...details })
      .catch(rethrowTakenCode);
    if (!affected) throw stationNotFound();
    return { id, ...details };
  }

  async remove(id: number): Promise<void> {
    const { affected } = await this.stations.delete(id).catch((error) => {
      if (!isForeignKeyViolation(error)) throw error;
      throw new AppError(
        409,
        'STATION_IN_USE',
        'A route or a trip uses this station',
      );
    });
    if (!affected) throw stationNotFound();
  }
}

const stationNotFound = () =>
  new AppError(404, 'STATION_NOT_FOUND', 'This station does not exist');

function rethrowTakenCode(error: unknown): never {
  if (!isUniqueViolation(error, 'stations_code_unique')) throw error;
  throw new AppError(
    409,
    'STATION_CODE_TAKEN',
    'Another station has this code',
  );
}
