import { AsyncLocalStorage } from 'node:async_hooks';
import { randomUUID } from 'node:crypto';
import { Logger } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';

const storage = new AsyncLocalStorage<{ requestId: string }>();
const logger = new Logger('Request');

/** The ID of the request being handled, or undefined in background work. */
export const currentRequestId = () => storage.getStore()?.requestId;

/** Gives each request an ID, and logs one line when it ends. */
export function requestContext(
  request: Request,
  response: Response,
  next: NextFunction,
): void {
  const sent = request.get('x-request-id');
  const requestId = sent && /^[\w-]{1,64}$/.test(sent) ? sent : randomUUID();
  response.setHeader('x-request-id', requestId);

  storage.run({ requestId }, () => {
    const startedAt = performance.now();
    // Only the path is logged. Query strings, headers and bodies can hold
    // personal details.
    const path = request.originalUrl.split('?')[0];
    response.on('finish', () => {
      const time = Math.round(performance.now() - startedAt);
      logger.log(`${request.method} ${path} ${response.statusCode} ${time}ms`);
    });
    next();
  });
}
