import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { ErrorResponse } from './common/app-error.js';
import { requestContext } from './common/request-context.js';
import { Env } from './config/env.js';

/** Setup that must happen before the app starts. The tests use it too. */
export function configureApp(app: NestExpressApplication): void {
  app.set('trust proxy', app.get(Env).TRUSTED_PROXIES);
  // This comes before the body parser, so its errors also have a request ID.
  app.use(requestContext);
  setupDocs(app);
}

/** Serves Swagger at /docs, and the OpenAPI file at /docs-json. */
function setupDocs(app: NestExpressApplication): void {
  const config = new DocumentBuilder()
    .setTitle('Train Ticket Booking API')
    .setDescription(
      'Unofficial portfolio project. It is not connected to Bangladesh Railway and does not sell real tickets.',
    )
    .addBearerAuth()
    .addSecurityRequirements('bearer')
    .addGlobalResponse({
      status: 'default',
      description: 'Every error has this format',
      type: ErrorResponse,
    })
    .build();
  SwaggerModule.setup('docs', app, () =>
    SwaggerModule.createDocument(app, config),
  );
}
