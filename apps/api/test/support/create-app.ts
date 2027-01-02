import type { INestApplication, Type } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { App } from 'supertest/types.js';
import { AppModule } from '../../src/app.module.js';
import { configureApp } from '../../src/configure-app.js';

/** Starts the whole API, with optional extra controllers for the test. */
export async function createApp(
  controllers: Type[] = [],
): Promise<INestApplication<App>> {
  const module = await Test.createTestingModule({
    imports: [AppModule],
    controllers,
  }).compile();
  const app = module.createNestApplication<INestApplication<App>>();
  configureApp(app);
  return app.init();
}
