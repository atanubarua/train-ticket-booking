import type { ConfigService } from '@nestjs/config';

/** Reads a port and stops the app if it is not a whole number from 1 to 65535. */
export function getPort(config: ConfigService, key: string): number {
  const value = config.getOrThrow<string>(key);
  const port = Number(value);
  if (!/^\d+$/.test(value) || port < 1 || port > 65535) {
    throw new Error(
      `${key} must be a whole number from 1 to 65535, but it is "${value}"`,
    );
  }
  return port;
}
