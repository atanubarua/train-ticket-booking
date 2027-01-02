import { ApiProperty } from '@nestjs/swagger';

export const PAYMENT_STATUSES = ['pending', 'succeeded', 'failed'] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export class PaymentResponse {
  id: string;
  bookingId: string;
  @ApiProperty({ enum: PAYMENT_STATUSES })
  status: PaymentStatus;
  /** Sample price in paisa. It always comes from the booking. */
  amountPaisa: number;
  /** @example "BDT" */
  currency: string;
  /** Send the passenger to this page of the payment provider. */
  checkoutUrl: string;
}
