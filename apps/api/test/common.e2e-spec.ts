import { Body, Controller, Get, Logger, Post } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Type } from 'class-transformer';
import { IsEmail, IsInt, ValidateNested } from 'class-validator';
import request from 'supertest';
import { Public } from '../src/auth/access.js';
import { AppError } from '../src/common/app-error.js';
import { createApp } from './support/create-app.js';

class Seat {
  @IsInt() number: number;
}

class SampleBody {
  @IsEmail() email: string;
  @ValidateNested({ each: true }) @Type(() => Seat) seats: Seat[];
}

@Public()
@Controller('sample')
class SampleController {
  @Post() create(@Body() body: SampleBody) {
    return body;
  }
  @Get('crash') crash() {
    throw new Error('password is hunter2');
  }
  @Get('library') library() {
    throw Object.assign(new Error('hunter2 was refused'), { status: 401 });
  }
  @Get('taken') taken() {
    throw new AppError(409, 'SEAT_TAKEN', 'The seat was just taken');
  }
}

describe('Every endpoint (e2e)', () => {
  let app: NestExpressApplication;
  const logs: string[] = [];

  beforeAll(async () => {
    for (const level of ['log', 'warn', 'error'] as const) {
      vi.spyOn(Logger.prototype, level).mockImplementation((message) => {
        logs.push(String(message));
      });
    }
    app = await createApp([SampleController]);
  });
  beforeEach(() => void (logs.length = 0));
  afterAll(async () => {
    await app.close();
    vi.restoreAllMocks();
  });

  const http = () => request(app.getHttpServer());

  it('returns 400 and names each bad field', async () => {
    const { body, headers } = await http()
      .post('/sample')
      .send({ email: 'x', seats: [{ number: 'one' }], role: 'admin' })
      .expect(400);
    expect(body).toEqual({
      code: 'VALIDATION_FAILED',
      message: 'Some fields are not valid',
      requestId: headers['x-request-id'],
      details: expect.arrayContaining([
        { field: 'email', message: 'email must be an email' },
        {
          field: 'seats.0.number',
          message: 'number must be an integer number',
        },
        { field: 'role', message: 'property role should not exist' },
      ]),
    });
  });

  it('returns 400 for broken JSON without repeating it', async () => {
    const { body } = await http()
      .post('/sample')
      .type('json')
      .send('{"password": hunter2')
      .expect(400);
    expect(body).toMatchObject({
      code: 'BAD_REQUEST',
      message: 'The request body is not valid JSON',
    });
    expect(body.requestId).toBeTruthy();
  });

  it('returns 413 for a very large body', async () => {
    const { body } = await http()
      .post('/sample')
      .send({ email: 'x'.repeat(200_000) })
      .expect(413);
    expect(body.code).toBe('PAYLOAD_TOO_LARGE');
  });

  it.each([
    ['an unexpected error', 'crash', 'password is hunter2'],
    ['an error from a library', 'library', 'hunter2 was refused'],
  ])('hides %s from the response, but logs it', async (_name, path, reason) => {
    const { body, text } = await http().get(`/sample/${path}`).expect(500);
    expect(body).toMatchObject({ code: 'INTERNAL_ERROR' });
    expect(text).not.toContain('hunter2');
    expect(logs.join('\n')).toContain(`Error: ${reason}`);
  });

  it('keeps the code of an expected error', async () => {
    const { body } = await http().get('/sample/taken').expect(409);
    expect(body).toMatchObject({
      code: 'SEAT_TAKEN',
      message: 'The seat was just taken',
    });
  });

  it('uses the same format for an unknown address', async () => {
    const { body } = await http().get('/nothing').expect(404);
    expect(body).toMatchObject({ code: 'NOT_FOUND' });
    expect(body.requestId).toBeTruthy();
  });

  it('accepts a safe request ID and replaces an unsafe one', async () => {
    const send = async (id: string) =>
      (await http().get('/nothing').set('x-request-id', id)).headers[
        'x-request-id'
      ];
    expect(await send('abc-123')).toBe('abc-123');
    expect(await send('bad id')).toMatch(/^[\da-f-]{36}$/);
  });

  it('logs the path of each request without the query string', async () => {
    await http().get('/nothing?token=hunter2');
    expect(logs.join('\n')).toMatch(/GET \/nothing 404 \d+ms/);
    expect(logs.join('\n')).not.toContain('hunter2');
  });

  it('lists every endpoint in Swagger', async () => {
    await http().get('/docs').expect(200);
    const { body } = await http().get('/docs-json').expect(200);
    expect(Object.keys(body.paths)).toEqual(
      expect.arrayContaining(['/health', '/sample', '/sample/crash']),
    );
  });
});
