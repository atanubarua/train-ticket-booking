import { HttpException } from '@nestjs/common';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class FieldError {
  @ApiProperty({ example: 'email' })
  field: string;

  @ApiProperty({ example: 'email must be an email' })
  message: string;
}

/** The body of every error response. */
export class ErrorResponse {
  @ApiProperty({ example: 'VALIDATION_FAILED' })
  code: string;

  @ApiProperty({ example: 'Some fields are not valid' })
  message: string;

  @ApiProperty({ format: 'uuid' })
  requestId: string;

  @ApiPropertyOptional({ type: [FieldError] })
  details?: FieldError[];
}

/** An expected error with a fixed code that clients can rely on. */
export class AppError extends HttpException {
  constructor(
    status: number,
    readonly code: string,
    message: string,
    readonly details?: FieldError[],
  ) {
    super(message, status);
  }
}
