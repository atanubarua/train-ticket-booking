import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Response } from 'express';
import { AppError, type ErrorResponse } from './app-error.js';
import { TooManyRequests } from './rate-limiter.js';
import { currentRequestId } from './request-context.js';

@Catch()
export class ErrorFilter implements ExceptionFilter {
  private readonly logger = new Logger('Error');

  catch(error: unknown, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<Response>();
    const { status, ...body } = this.describe(error);
    if (status >= 500) {
      // The full reason goes to the logs only.
      this.logger.error(
        error instanceof Error ? (error.stack ?? error.message) : error,
      );
    }
    if (response.headersSent) {
      response.end();
      return;
    }
    if (error instanceof TooManyRequests) {
      response.setHeader('retry-after', error.retryAfterSeconds);
    }
    response.status(status).json({
      code: body.code,
      message: body.message,
      requestId: currentRequestId() ?? '',
      details: body.details,
    } satisfies ErrorResponse);
  }

  private describe(
    error: unknown,
  ): Omit<ErrorResponse, 'requestId'> & { status: number } {
    if (error instanceof AppError) {
      const { code, message, details } = error;
      return { status: error.getStatus(), code, message, details };
    }
    const status = clientErrorStatus(error);
    if (status === undefined) {
      return {
        status: 500,
        code: 'INTERNAL_ERROR',
        message: 'Something went wrong. Please try again.',
      };
    }
    return {
      status,
      code: HttpStatus[status] ?? 'BAD_REQUEST',
      message: isJsonError(error)
        ? 'The request body is not valid JSON'
        : (error as Error).message,
    };
  }
}

/**
 * Finds a 4xx status on errors from Nest and from Express body parsing.
 * Other libraries also put a status on their errors, so `expose` must be true.
 */
function clientErrorStatus(error: unknown): number | undefined {
  const { status, expose } = (error ?? {}) as {
    status?: unknown;
    expose?: unknown;
  };
  const code =
    error instanceof HttpException ? error.getStatus() : expose && status;
  return typeof code === 'number' && code >= 400 && code < 500
    ? code
    : undefined;
}

const isJsonError = (error: unknown) =>
  (error as Error).message.includes('JSON');
