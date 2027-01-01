import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Redis } from 'ioredis';
import pg from 'pg';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from './../src/app.module.js';
import { POSTGRES_POOL } from './../src/postgres/postgres.module.js';
import { REDIS_CLIENT } from './../src/redis/redis.module.js';

// Nothing listens on port 1, so connections are refused.
const CLOSED_PORT = 1;

describe('GET /health (e2e)', () => {
  let app: INestApplication<App>;

  const start = async (
    broken: { postgres?: boolean; redis?: boolean } = {},
  ) => {
    const builder = Test.createTestingModule({ imports: [AppModule] });
    if (broken.postgres) {
      builder
        .overrideProvider(POSTGRES_POOL)
        .useValue(new pg.Pool({ host: '127.0.0.1', port: CLOSED_PORT }));
    }
    if (broken.redis) {
      const redis = new Redis({
        host: '127.0.0.1',
        port: CLOSED_PORT,
        maxRetriesPerRequest: 1,
      });
      redis.on('error', () => {});
      builder.overrideProvider(REDIS_CLIENT).useValue(redis);
    }
    app = (await builder.compile()).createNestApplication();
    await app.init();
  };

  afterEach(async () => {
    await app.close();
  });

  it('returns 200 when both services are running', async () => {
    await start();
    const { body } = await request(app.getHttpServer())
      .get('/health')
      .expect(200);
    expect(body.status).toBe('ok');
    expect(body.details).toEqual({
      postgres: { status: 'up' },
      redis: { status: 'up' },
    });
  });

  it('returns 503 and hides the reason when PostgreSQL is down', async () => {
    await start({ postgres: true });
    const { body } = await request(app.getHttpServer())
      .get('/health')
      .expect(503);
    expect(body.details).toEqual({
      postgres: { status: 'down' },
      redis: { status: 'up' },
    });
    expect(JSON.stringify(body)).not.toContain('ECONNREFUSED');
  });

  it('returns 503 when Redis is down', async () => {
    await start({ redis: true });
    const { body } = await request(app.getHttpServer())
      .get('/health')
      .expect(503);
    expect(body.details).toEqual({
      postgres: { status: 'up' },
      redis: { status: 'down' },
    });
  });
});
