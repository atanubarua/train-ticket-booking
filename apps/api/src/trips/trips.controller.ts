import { Controller, Get, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Public } from '../auth/access.js';
import { JourneysService } from './journeys.service.js';
import { SearchTripsDto, TripResponse } from './trips.dto.js';

@ApiTags('Trips')
@Public()
@Controller('trips')
export class TripsController {
  constructor(private readonly journeys: JourneysService) {}

  /**
   * Finds direct trains between two stations. Trains that have already left
   * "from" are not in the list. Times and fares are sample data.
   */
  @Get()
  search(@Query() query: SearchTripsDto): Promise<TripResponse[]> {
    return this.journeys.search(query);
  }
}
