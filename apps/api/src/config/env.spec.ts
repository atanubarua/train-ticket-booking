import { readEnv } from './env.js';

const valid = {
  POSTGRES_HOST: 'localhost',
  POSTGRES_PORT: '5432',
  POSTGRES_USER: 'user',
  POSTGRES_PASSWORD: 'secret-value',
  POSTGRES_DB: 'db',
  REDIS_HOST: 'localhost',
  REDIS_PORT: '6379',
  ACCESS_TOKEN_SECRET: 'x'.repeat(32),
};

describe('readEnv', () => {
  it('reads numbers and uses the default booking rules', () => {
    expect(readEnv(valid)).toMatchObject({
      PORT: 4000,
      POSTGRES_PORT: 5432,
      BOOKING_WINDOW_DAYS: 7,
      SALE_OPENS_EAST: '14:00',
      SEAT_LIMIT: 4,
      HOLD_MINUTES: 10,
    });
  });

  it('lets the environment change a booking rule', () => {
    expect(readEnv({ ...valid, HOLD_MINUTES: '5' }).HOLD_MINUTES).toBe(5);
  });

  it('lists every problem at once, without showing values', () => {
    const { POSTGRES_HOST: _host, REDIS_PORT: _port, ...rest } = valid;
    let message = '';
    try {
      readEnv({ ...rest, POSTGRES_DB: '', PORT: 'wrong-value' });
    } catch (error) {
      message = (error as Error).message;
    }
    expect(message).toContain('- POSTGRES_HOST is missing');
    expect(message).toContain('- POSTGRES_DB is missing');
    expect(message).toContain('- REDIS_PORT must be a whole number');
    expect(message).toContain('- PORT must be a whole number');
    expect(message).not.toMatch(/secret-value|wrong-value/);
  });

  it.each(['', '8:00', '24:00', '08:60', '08:00:00'])(
    'rejects the time "%s"',
    (SALE_OPENS_WEST) => {
      expect(() => readEnv({ ...valid, SALE_OPENS_WEST })).toThrow(
        'SALE_OPENS_WEST must be a time like 08:00',
      );
    },
  );

  it.each(['', ' ', 'abc', '0', '-1', '65536', '54.5', '1e3', '5432abc'])(
    'rejects the port "%s"',
    (POSTGRES_PORT) => {
      expect(() => readEnv({ ...valid, POSTGRES_PORT })).toThrow(
        'POSTGRES_PORT must be a whole number from 1 to 65535',
      );
    },
  );

  it('refuses the example secret in production only', () => {
    const env = { ...valid, ACCESS_TOKEN_SECRET: 'local_dev_only'.repeat(3) };
    expect(() => readEnv(env)).not.toThrow();
    expect(() => readEnv({ ...env, NODE_ENV: 'production' })).toThrow(
      'ACCESS_TOKEN_SECRET still has the public value',
    );
  });

  it('allows the fake payment provider in production only as a demo', () => {
    const env = {
      ...valid,
      NODE_ENV: 'production',
      PAYMENT_SECRET: 'y'.repeat(32),
    };
    const problem = 'production needs DEMO_MODE=true';
    expect(() => readEnv(env)).toThrow(problem);
    expect(() => readEnv({ ...env, DEMO_MODE: 'false' })).toThrow(problem);
    expect(() => readEnv({ ...env, DEMO_MODE: 'yes' })).toThrow(problem);
    expect(readEnv({ ...env, DEMO_MODE: 'true' }).DEMO_MODE).toBe(true);
    expect(() =>
      readEnv({ ...env, DEMO_MODE: 'true', PAYMENT_SECRET: undefined }),
    ).toThrow('PAYMENT_SECRET');
  });

  it.each(['1', '65535'])('accepts the port %s', (PORT) => {
    expect(readEnv({ ...valid, PORT }).PORT).toBe(Number(PORT));
  });
});
