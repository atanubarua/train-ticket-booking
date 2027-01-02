import { type ValidationError, ValidationPipe } from '@nestjs/common';
import { AppError, type FieldError } from './app-error.js';

/** Checks every request against its class, and rejects unknown fields. */
export const createValidationPipe = () =>
  new ValidationPipe({
    transform: true,
    whitelist: true,
    forbidNonWhitelisted: true,
    exceptionFactory: (errors) =>
      new AppError(
        400,
        'VALIDATION_FAILED',
        'Some fields are not valid',
        flatten(errors),
      ),
  });

function flatten(errors: ValidationError[], parent = ''): FieldError[] {
  return errors.flatMap(({ property, constraints, children }) => {
    const field = parent + property;
    return [
      ...Object.values(constraints ?? {}).map((message) => ({
        field,
        message,
      })),
      ...flatten(children ?? [], `${field}.`),
    ];
  });
}
