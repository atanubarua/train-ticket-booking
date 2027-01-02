import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  Put,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Roles } from '../auth/access.js';
import { ParseId } from '../common/parse-id.js';
import {
  AddCoachDto,
  AddTrainDto,
  EditTrainDto,
  TrainResponse,
  TrainSummaryResponse,
} from './trains.dto.js';
import { TrainsService } from './trains.service.js';

@ApiTags('Admin: trains')
@Roles('admin')
@Controller('admin')
export class AdminTrainsController {
  constructor(private readonly trains: TrainsService) {}

  @Get('trains')
  list(): Promise<TrainSummaryResponse[]> {
    return this.trains.list();
  }

  @Get('trains/:id')
  get(@Param('id', ParseId) id: number): Promise<TrainResponse> {
    return this.trains.get(id);
  }

  /** Creates a train with all its coaches and seats. */
  @Post('trains')
  add(@Body() body: AddTrainDto): Promise<TrainResponse> {
    return this.trains.add(body);
  }

  /** Trips that already exist keep their old times. */
  @Put('trains/:id')
  edit(
    @Param('id', ParseId) id: number,
    @Body() body: EditTrainDto,
  ): Promise<TrainResponse> {
    return this.trains.edit(id, body);
  }

  @Delete('trains/:id')
  @HttpCode(204)
  remove(@Param('id', ParseId) id: number): Promise<void> {
    return this.trains.remove(id);
  }

  /** Creates a coach with all its seats. */
  @Post('trains/:id/coaches')
  addCoach(
    @Param('id', ParseId) id: number,
    @Body() body: AddCoachDto,
  ): Promise<TrainResponse> {
    return this.trains.addCoach(id, body);
  }

  /** Fails if one of its seats has reservations. */
  @Delete('coaches/:id')
  @HttpCode(204)
  removeCoach(@Param('id', ParseId) id: number): Promise<void> {
    return this.trains.removeCoach(id);
  }

  /** Fails if the seat has reservations, including old ones. */
  @Delete('seats/:id')
  @HttpCode(204)
  removeSeat(@Param('id', ParseId) id: number): Promise<void> {
    return this.trains.removeSeat(id);
  }
}
