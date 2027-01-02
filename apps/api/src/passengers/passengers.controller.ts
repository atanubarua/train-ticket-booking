import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { CurrentUser, type SignedInUser } from '../auth/access.js';
import { PassengerResponse, SavePassengerDto } from './passengers.dto.js';
import { PassengersService } from './passengers.service.js';

@ApiTags('Saved passengers')
@Controller('passengers')
export class PassengersController {
  constructor(private readonly passengers: PassengersService) {}

  @Get()
  list(@CurrentUser() user: SignedInUser): Promise<PassengerResponse[]> {
    return this.passengers.list(user.id);
  }

  @Post()
  add(
    @CurrentUser() user: SignedInUser,
    @Body() body: SavePassengerDto,
  ): Promise<PassengerResponse> {
    return this.passengers.add(user.id, body);
  }

  @Put(':id')
  edit(
    @CurrentUser() user: SignedInUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: SavePassengerDto,
  ): Promise<PassengerResponse> {
    return this.passengers.edit(user.id, id, body);
  }

  /** Does not change old bookings. */
  @Delete(':id')
  @HttpCode(204)
  remove(
    @CurrentUser() user: SignedInUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.passengers.remove(user.id, id);
  }
}
