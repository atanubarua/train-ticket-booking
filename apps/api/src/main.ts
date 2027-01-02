import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppLogger } from './common/app-logger.js';
import { Env } from './config/env.js';
import { configureApp } from './configure-app.js';
import { ServerModule } from './server.module.js';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(ServerModule, {
    logger: new AppLogger(),
    // Needed to check the signature of payment results.
    rawBody: true,
  });
  app.enableShutdownHooks();
  configureApp(app);
  await app.listen(app.get(Env).PORT);
}
await bootstrap();
