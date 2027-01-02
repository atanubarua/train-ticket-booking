import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { AppLogger } from './common/app-logger.js';
import { Env } from './config/env.js';
import { configureApp } from './configure-app.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { logger: new AppLogger() });
  app.enableShutdownHooks();
  configureApp(app);
  await app.listen(app.get(Env).PORT);
}
await bootstrap();
