import { resolve } from 'node:path';

/** The .env file is in the repository root, shared with Docker Compose. */
export const ENV_FILE = resolve(import.meta.dirname, '../../../../.env');
