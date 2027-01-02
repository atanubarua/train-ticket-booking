import { Body, Controller, Get, Param, Put } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Roles } from '../auth/access.js';
import { ParseId } from '../common/parse-id.js';
import { FareDto, SaveFaresDto } from './fares.dto.js';
import { FaresService } from './fares.service.js';

@ApiTags('Admin: fares')
@Roles('admin')
@Controller('admin/routes/:routeId/fares')
export class AdminFaresController {
  constructor(private readonly fares: FaresService) {}

  /** Shows the sample fare of the whole route for each class. */
  @Get()
  list(@Param('routeId', ParseId) routeId: number): Promise<FareDto[]> {
    return this.fares.list(routeId);
  }

  /** Replaces all fares of a route. Seats that are already sold keep theirs. */
  @Put()
  save(
    @Param('routeId', ParseId) routeId: number,
    @Body() body: SaveFaresDto,
  ): Promise<FareDto[]> {
    return this.fares.save(routeId, body);
  }
}
