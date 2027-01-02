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
  RouteResponse,
  RouteSummaryResponse,
  SaveRouteDto,
} from './routes.dto.js';
import { RoutesService } from './routes.service.js';

@ApiTags('Admin: routes')
@Roles('admin')
@Controller('admin/routes')
export class AdminRoutesController {
  constructor(private readonly routes: RoutesService) {}

  @Get()
  list(): Promise<RouteSummaryResponse[]> {
    return this.routes.list();
  }

  @Get(':id')
  get(@Param('id', ParseId) id: number): Promise<RouteResponse> {
    return this.routes.get(id);
  }

  @Post()
  add(@Body() body: SaveRouteDto): Promise<RouteResponse> {
    return this.routes.add(body);
  }

  /** Replaces the name and all stops. */
  @Put(':id')
  edit(
    @Param('id', ParseId) id: number,
    @Body() body: SaveRouteDto,
  ): Promise<RouteResponse> {
    return this.routes.edit(id, body);
  }

  @Delete(':id')
  @HttpCode(204)
  remove(@Param('id', ParseId) id: number): Promise<void> {
    return this.routes.remove(id);
  }
}
