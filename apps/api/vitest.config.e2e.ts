import { defineConfig } from 'vitest/config';
import { loadEnvironmentFile } from './src/config/env-file.js';

loadEnvironmentFile();
// Tests never use the development database. Worker processes inherit this value.
process.env.POSTGRES_DB = `${process.env.POSTGRES_DB}_test`;

process.env.REDIS_DB = '15';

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
