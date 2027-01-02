import { ApiProperty } from '@nestjs/swagger';

/** "refund_due" means that the seats were lost and the money is on its way. */
export const PAYMENT_STATUSES = [
  'pending',
  'succeeded',
  'failed',
  'refund_due',
  'refunded',
] as const;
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
