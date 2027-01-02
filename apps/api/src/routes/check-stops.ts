import type { FieldError } from '../common/app-error.js';
import type { RouteStopDto } from './routes.dto.js';

/** Finds stops that cannot follow each other on a real train journey. */
export function checkStops(stops: RouteStopDto[]): FieldError[] {
  const errors: FieldError[] = [];
  const seen = new Set<number>();

  for (const [index, stop] of stops.entries()) {
    const fail = (field: keyof RouteStopDto, message: string) =>
      errors.push({ field: `stops.${index}.${field}`, message });
    const before = stops[index - 1];

    if (seen.has(stop.stationId)) {
      fail('stationId', 'A route can use a station only once');
    }
    seen.add(stop.stationId);

    if (!before) {
      for (const field of [
        'arrivalMinute',
        'departureMinute',
        'chargeableKm',
      ] as const) {
        if (stop[field] !== 0) fail(field, 'Must be 0 for the first stop');
      }
      continue;
    }
    if (stop.arrivalMinute <= before.departureMinute) {
      fail('arrivalMinute', 'Must be later than the stop before it');
    }
    if (stop.departureMinute < stop.arrivalMinute) {
      fail('departureMinute', 'Must not be earlier than the arrival');
    }
    if (stop.chargeableKm <= before.chargeableKm) {
      fail('chargeableKm', 'Must be more than the stop before it');
    }
    if (
      index === stops.length - 1 &&
      stop.departureMinute > stop.arrivalMinute
    ) {
      fail('departureMinute', 'Must equal the arrival for the last stop');
    }
  }
  return errors;
}
