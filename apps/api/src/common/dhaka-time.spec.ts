import { toDhakaTime } from './dhaka-time.js';

describe('toDhakaTime', () => {
  it.each([
    ['2027-01-31T01:45:00Z', '2027-01-31T07:45:00+06:00'],
    ['2027-12-31T18:00:00Z', '2028-01-01T00:00:00+06:00'],
  ])('writes %s as %s', (utc, dhaka) => {
    expect(toDhakaTime(new Date(utc))).toBe(dhaka);
    expect(new Date(dhaka)).toEqual(new Date(utc));
  });
});
