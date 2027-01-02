import { applyDecorators } from '@nestjs/common';
import { IsString, Length, Matches } from 'class-validator';
import { Trim } from './transforms.js';

/** One line of text, such as a name. Spaces at both ends are removed. */
export const IsName = (maxLength = 100) =>
  applyDecorators(
    Trim(),
    IsString(),
    Length(1, maxLength),
    // PostgreSQL cannot store some of these characters.
    Matches(/^\P{Cc}*$/u, {
      message: '$property must not contain control characters',
    }),
  );
