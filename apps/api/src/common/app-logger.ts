import { ConsoleLogger } from '@nestjs/common';
import { currentRequestId } from './request-context.js';

/** Adds the request ID to every line. Writes JSON in production. */
export class AppLogger extends ConsoleLogger {
  constructor() {
    super({ json: process.env.NODE_ENV === 'production' });
  }

  protected override formatContext(context: string): string {
    const requestId = currentRequestId();
    return super.formatContext(context) + (requestId ? `[${requestId}] ` : '');
  }

  protected override getJsonLogObject(
    ...args: Parameters<ConsoleLogger['getJsonLogObject']>
  ) {
    return {
      ...super.getJsonLogObject(...args),
      requestId: currentRequestId(),
    };
  }
}
