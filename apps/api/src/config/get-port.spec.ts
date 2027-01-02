import type { ConfigService } from '@nestjs/config';
import { getPort } from './get-port.js';

const configWith = (value: string) =>
  ({ getOrThrow: () => value }) as unknown as ConfigService;

describe('getPort', () => {
  it.each(['1', '5432', '65535'])('accepts %s', (value) => {
    expect(getPort(configWith(value), 'TEST_PORT')).toBe(Number(value));
  });

  it.each(['', ' ', 'abc', '0', '-1', '65536', '54.5', '1e3', '5432abc'])(
    'rejects "%s"',
    (value) => {
      expect(() => getPort(configWith(value), 'TEST_PORT')).toThrow(
        'TEST_PORT must be a whole number from 1 to 65535',
      );
    },
  );
});
