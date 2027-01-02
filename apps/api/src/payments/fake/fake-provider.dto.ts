import { ApiProperty } from '@nestjs/swagger';
import { IsIn, IsInt, Max, Min } from 'class-validator';

const OUTCOMES = ['succeeded', 'failed'] as const;

export class ChooseResultDto {
  @ApiProperty({ enum: OUTCOMES })
  @IsIn(OUTCOMES)
  outcome: (typeof OUTCOMES)[number];

  /** How many times the result is sent. 0 is no response, 2 is a repeated one. */
  @IsInt()
  @Min(0)
  @Max(5)
  callbacks: number = 1;

  /** More than 0 is a late result. Until then the payment is pending. */
  @IsInt()
  @Min(0)
  @Max(3600)
  delaySeconds: number = 0;
}

export class FakePaymentResponse {
  paymentId: string;
  @ApiProperty({ enum: ['pending', ...OUTCOMES] })
  status: 'pending' | (typeof OUTCOMES)[number];
  amountPaisa: number;
  /** @example "BDT" */
  currency: string;
  refunded: boolean;
}
