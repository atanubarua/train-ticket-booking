import { existsSync } from 'node:fs';
import { loadEnvFile } from 'node:process';
import { ConfigService } from '@nestjs/config';
import { DataSource } from 'typeorm';
import { ENV_FILE } from '../config/env-file.js';
import { databaseOptions } from './database-options.js';

// Only the TypeORM command line uses this file. The API uses DatabaseModule.
if (existsSync(ENV_FILE)) loadEnvFile(ENV_FILE);

export default new DataSource(databaseOptions(new ConfigService()));
