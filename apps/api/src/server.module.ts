import { Module } from '@nestjs/common';
import { AppModule } from './app.module.js';
import { JobsModule } from './jobs/jobs.module.js';

/** The running server. Commands and most tests use AppModule, without jobs. */
@Module({ imports: [AppModule, JobsModule] })
export class ServerModule {}
