import {
  Controller,
  Headers,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  type RawBodyRequest,
  Req,
} from '@nestjs/common';
import type { Request } from 'express';
import { ApiHeader, ApiTags } from '@nestjs/swagger';
import { CurrentUser, Public, type SignedInUser } from '../auth/access.js';
import { AppError } from '../common/app-error.js';
import { PaymentProvider } from './payment-provider.js';
import { PaymentResponse } from './payments.dto.js';
import { PaymentsService } from './payments.service.js';

@ApiTags('Payments')
@Controller()
export class PaymentsController {
  constructor(
    private readonly payments: PaymentsService,
    private readonly provider: PaymentProvider,
  ) {}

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

  /**
   * For the payment provider only. The signature shows who sent it. Sending the
   * same result again is fine.
   */
  @Public()
  @Post('payments/callback')
  @HttpCode(204)
  async callback(@Req() request: RawBodyRequest<Request>): Promise<void> {
    const result = this.provider.readCallback(
      request.rawBody ?? Buffer.alloc(0),
      request.headers,
    );
    if (!result) {
      throw new AppError(
        401,
        'WRONG_SIGNATURE',
        'This message does not come from the payment provider',
      );
    }
    await this.payments.handle(result);
  }
}
