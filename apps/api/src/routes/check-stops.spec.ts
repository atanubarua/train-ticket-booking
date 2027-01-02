import { checkStops } from './check-stops.js';
import type { RouteStopDto } from './routes.dto.js';

const stop = (
  stationId: number,
  arrivalMinute: number,
  departureMinute: number,
  chargeableKm: number,
): RouteStopDto => ({
  stationId,
  arrivalMinute,
  departureMinute,
  chargeableKm,
});
const first = stop(1, 0, 0, 0);
const last = stop(9, 300, 300, 320);

describe('checkStops', () => {
  it('accepts a route where everything increases', () => {
    expect(checkStops([first, stop(2, 50, 53, 60), last])).toEqual([]);
  });

  it.each([
    ['a repeated station', stop(1, 50, 53, 60), 'stationId'],
    ['the same time as the stop before', stop(2, 0, 5, 60), 'arrivalMinute'],
    ['leaving before arriving', stop(2, 50, 49, 60), 'departureMinute'],
    ['the same distance', stop(2, 50, 53, 0), 'chargeableKm'],
  ])('rejects %s', (_name, middle, field) => {
    expect(checkStops([first, middle, last])).toEqual([
      { field: `stops.1.${field}`, message: expect.any(String) },
    ]);
  });

  it('rejects a stop after the next one', () => {
    const errors = checkStops([first, stop(2, 301, 302, 330), last]);
    expect(errors.map(({ field }) => field)).toEqual([
      'stops.2.arrivalMinute',
      'stops.2.chargeableKm',
    ]);
  });

  it('rejects a first stop that is not at 0', () => {
    expect(checkStops([stop(1, 1, 2, 3), last])).toHaveLength(3);
  });

  it('rejects waiting at the last stop', () => {
    expect(checkStops([first, stop(9, 300, 310, 320)])).toHaveLength(1);
  });
});
