import { Global, Module } from '@nestjs/common';
import { APP_FILTER, APP_PIPE } from '@nestjs/core';
import { ErrorFilter } from './error.filter.js';
import { RateLimiter } from './rate-limiter.js';
import { createValidationPipe } from './validation.pipe.js';

/** Validation and one error format for every endpoint. */
@Global()
@Module({
  providers: [
    RateLimiter,
    { provide: APP_PIPE, useFactory: createValidationPipe },
    { provide: APP_FILTER, useClass: ErrorFilter },
  ],
  exports: [RateLimiter],
})
export class CommonModule {}
