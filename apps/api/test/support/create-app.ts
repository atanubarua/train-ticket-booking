import type { Type } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { AppModule } from '../../src/app.module.js';
import { configureApp } from '../../src/configure-app.js';

/** Starts the whole API, with optional extra controllers for the test. */
export async function createApp(
  controllers: Type[] = [],
): Promise<NestExpressApplication> {
  const module = await Test.createTestingModule({
    imports: [AppModule],
    controllers,
  }).compile();
  const app = module.createNestApplication<NestExpressApplication>({
    rawBody: true,
  });
  configureApp(app);
  return app.init();
}
