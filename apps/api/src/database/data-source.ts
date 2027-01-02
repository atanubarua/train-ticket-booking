import { DataSource } from 'typeorm';
import { loadEnvironmentFile } from '../config/env-file.js';
import { readEnv } from '../config/env.js';
import { databaseOptions } from './database-options.js';

// Only the TypeORM command line uses this file. The API uses DatabaseModule.
loadEnvironmentFile();

export default new DataSource(databaseOptions(readEnv()));
