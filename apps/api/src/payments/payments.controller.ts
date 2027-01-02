import {
  Controller,
  Headers,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import { ApiHeader, ApiTags } from '@nestjs/swagger';
import { CurrentUser, type SignedInUser } from '../auth/access.js';
import { AppError } from '../common/app-error.js';
import { PaymentResponse } from './payments.dto.js';
import { PaymentsService } from './payments.service.js';

@ApiTags('Payments')
@Controller()
export class PaymentsController {
  constructor(private readonly payments: PaymentsService) {}

  /**
   * Starts a payment for a booking on hold. It is safe to send the same request
   * again. After a failed payment, use a new key to try again.
   */
  @Post('bookings/:id/payments')
  @ApiHeader({
    name: 'Idempotency-Key',
    required: true,
    description: 'A new random text for each try, for example a UUID',
  })
  start(
    @CurrentUser() user: SignedInUser,
    @Param('id', ParseUUIDPipe) bookingId: string,
    @Headers('idempotency-key') key?: string,
  ): Promise<PaymentResponse> {
    if (!key || key.length > 200) {
      throw new AppError(
        400,
        'IDEMPOTENCY_KEY_REQUIRED',
        'Send an Idempotency-Key header with 1 to 200 characters',
      );
    }
    return this.payments.start(user.id, bookingId, key);
  }
}
