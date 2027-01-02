import { existsSync } from 'node:fs';
import { loadEnvFile } from 'node:process';
import { defineConfig } from 'vitest/config';
import { ENV_FILE } from './src/config/env-file.js';

if (existsSync(ENV_FILE)) loadEnvFile(ENV_FILE);
// Tests never use the development database. Worker processes inherit this value.
process.env.POSTGRES_DB = `${process.env.POSTGRES_DB}_test`;

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['**/*.e2e-spec.ts'],
    globalSetup: './test/support/global-setup.ts',
    // All files share one test database.
    fileParallelism: false,
  },
});
