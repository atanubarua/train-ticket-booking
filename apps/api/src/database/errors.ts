import { QueryFailedError } from 'typeorm';

/** True if PostgreSQL rejected a row because of this unique constraint. */
export const isUniqueViolation = (error: unknown, constraint: string) =>
  isViolation(error, '23505', constraint);

function isViolation(error: unknown, code: string, constraint: string) {
  if (!(error instanceof QueryFailedError)) return false;
  const cause = error.driverError as { code?: string; constraint?: string };
  return cause.code === code && cause.constraint === constraint;
}
