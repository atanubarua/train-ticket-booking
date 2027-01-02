import { QueryFailedError } from 'typeorm';

/** True if PostgreSQL rejected a row because of this unique constraint. */
export const isUniqueViolation = (error: unknown, constraint: string) =>
  isViolation(error, '23505', constraint);

/** True if a row is still used, or refers to a row that does not exist. */
export const isForeignKeyViolation = (error: unknown) =>
  isViolation(error, '23503');

/** True if the seat is already sold or held on a part of the journey. */
export const isOverlap = (error: unknown) =>
  isViolation(error, '23P01', 'no_overlapping_journeys');

/** True if PostgreSQL stopped this transaction to end a deadlock. */
export const isDeadlock = (error: unknown) => isViolation(error, '40P01');

function isViolation(error: unknown, code: string, constraint?: string) {
  if (!(error instanceof QueryFailedError)) return false;
  const cause = error.driverError as { code?: string; constraint?: string };
  return (
    cause.code === code && (!constraint || cause.constraint === constraint)
  );
}
