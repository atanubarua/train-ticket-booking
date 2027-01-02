import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { loadEnvFile } from 'node:process';

/** The .env file is in the repository root, shared with Docker Compose. */
const ENV_FILE = resolve(import.meta.dirname, '../../../../.env');

/** Adds the values in .env to process.env. Values that are already set win. */
export function loadEnvironmentFile(): void {
  if (existsSync(ENV_FILE)) loadEnvFile(ENV_FILE);
}
