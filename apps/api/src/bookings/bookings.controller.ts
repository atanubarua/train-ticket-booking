import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { CurrentUser, type SignedInUser } from '../auth/access.js';
import { BookingResponse, HoldSeatsDto } from './bookings.dto.js';
import { BookingsService } from './bookings.service.js';

@ApiTags('Bookings')
@Controller('bookings')
export class BookingsController {
  constructor(private readonly bookings: BookingsService) {}

  /**
   * Holds seats for 10 minutes by default, so the passenger can pay. Returns
   * 409 and holds nothing if one of the seats is taken.
   */
  @Post()
  hold(
    @CurrentUser() user: SignedInUser,
    @Body() body: HoldSeatsDto,
  ): Promise<BookingResponse> {
    return this.bookings.hold(user.id, body);
  }

  @Get(':id')
  get(
    @CurrentUser() user: SignedInUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<BookingResponse> {
    return this.bookings.get(user.id, id);
  }

  /** Releases the seats early. Works only before payment. */
  @Delete(':id/hold')
  @HttpCode(204)
  release(
    @CurrentUser() user: SignedInUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.bookings.release(user.id, id);
  }
}
