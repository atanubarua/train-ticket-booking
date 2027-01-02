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
import { Public, Roles } from '../auth/access.js';
import { ParseId } from '../common/parse-id.js';
import { SaveStationDto, StationResponse } from './stations.dto.js';
import { StationsService } from './stations.service.js';

@ApiTags('Stations')
@Public()
@Controller('stations')
export class StationsController {
  constructor(private readonly stations: StationsService) {}

  @Get()
  list(): Promise<StationResponse[]> {
    return this.stations.list();
  }
}

@ApiTags('Admin: stations')
@Roles('admin')
@Controller('admin/stations')
export class AdminStationsController {
  constructor(private readonly stations: StationsService) {}

  @Post()
  add(@Body() body: SaveStationDto): Promise<StationResponse> {
    return this.stations.add(body);
  }

  @Put(':id')
  edit(
    @Param('id', ParseId) id: number,
    @Body() body: SaveStationDto,
  ): Promise<StationResponse> {
    return this.stations.edit(id, body);
  }

  @Delete(':id')
  @HttpCode(204)
  remove(@Param('id', ParseId) id: number): Promise<void> {
    return this.stations.remove(id);
  }
}
