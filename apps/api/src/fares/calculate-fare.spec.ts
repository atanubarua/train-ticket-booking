import { calculateFare } from './calculate-fare.js';

describe('calculateFare', () => {
  it.each([1, 7, 320, 321, 4999])(
    'costs exactly the full fare for a whole route of %i km',
    (fullKm) => {
      for (const taka of [1, 99, 345, 777, 1_590, 100_000]) {
        expect(calculateFare(taka * 100, fullKm, fullKm)).toBe(taka * 100);
      }
    },
  );

  it.each([
    // full fare, km, full km, expected, all money in paisa
    [34_500, 160, 320, 17_300, '172.50 goes up to 173'],
    [32_000, 80, 320, 8_000, 'a whole result stays the same'],
    [32_100, 1, 321, 100, 'exactly 1 Taka'],
    [32_200, 1, 321, 200, 'a little over 1 Taka'],
    [100, 1, 320, 100, 'never free'],
  ])('%i paisa for %i of %i km is %i: %s', (full, km, fullKm, expected) => {
    expect(calculateFare(full, km, fullKm)).toBe(expected);
  });

  it('never costs less for a longer journey, or more than the full fare', () => {
    let previous = 0;
    for (let km = 1; km <= 320; km++) {
      const fare = calculateFare(34_500, km, 320);
      expect(fare).toBeGreaterThanOrEqual(previous);
      expect(fare % 100).toBe(0);
      previous = fare;
    }
    expect(previous).toBe(34_500);
  });

  it.each([0, -1, 321, NaN])('rejects %d km', (km) => {
    expect(() => calculateFare(34_500, km, 320)).toThrow(RangeError);
  });
});
