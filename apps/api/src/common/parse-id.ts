import { Injectable, type PipeTransform } from '@nestjs/common';
import { AppError } from './app-error.js';

const MAX_INTEGER = 2 ** 31 - 1;

/** Reads a whole number from the address that fits in a PostgreSQL integer. */
@Injectable()
export class ParseId implements PipeTransform<string, number> {
  transform(value: string): number {
    const id = Number(value);
    if (!/^\d+$/.test(value) || id > MAX_INTEGER) {
      throw new AppError(400, 'BAD_ID', 'The ID must be a whole number');
    }
    return id;
  }
}
