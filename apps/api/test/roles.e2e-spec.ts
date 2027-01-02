import { Controller, Get } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { CurrentUser, Roles, type SignedInUser } from '../src/auth/access.js';
import { AuthService } from '../src/auth/auth.service.js';
import { createApp } from './support/create-app.js';

// Everything else must need a login. Add an endpoint here only on purpose.
const PUBLIC = [
  'GET /fake-provider/payments/{id}',
  'GET /health',
  'GET /stations',
  'GET /trips',
  'GET /trips/{id}/seats',
  'POST /auth/login',
  'POST /auth/logout',
  'POST /auth/refresh',
  'POST /auth/sign-up',
  'POST /fake-provider/payments/{id}',
  'POST /payments/callback',
];

const METHODS = ['get', 'post', 'put', 'patch', 'delete'] as const;

@Roles('admin')
@Controller('sample')
class SampleController {
  @Get('admins') admins(@CurrentUser() user: SignedInUser) {
    return user;
  }
  @Roles('checker') @Get('checkers') checkers() {}
}

describe('Roles (e2e)', () => {
  let app: NestExpressApplication;
  const account = {
    name: 'Sample User',
    email: 'roles@example.com',
    phone: '01712345678',
    password: 'correct horse',
  };

  beforeAll(async () => {
    app = await createApp([SampleController]);
  });
  afterAll(() => app.close());

  const http = () => request(app.getHttpServer());
  const get = (path: string, token: string) =>
    http().get(path).set('authorization', `Bearer ${token}`);
  const login = async () => {
    const { email, password } = account;
    const { body } = await http()
      .post('/auth/login')
      .send({ email, password })
      .expect(200);
    return body;
  };

  it('needs a login for every endpoint that is not public', async () => {
    const { body } = await http().get('/docs-json').expect(200);
    const open: string[] = [];
    for (const [path, operations] of Object.entries<object>(body.paths)) {
      for (const method of METHODS.filter((name) => name in operations)) {
        const url = path.replace(/{\w+}/g, '1');
        const { body: error } = await http()[method](url);
        if (error.code !== 'NOT_SIGNED_IN')
          open.push(`${method.toUpperCase()} ${path}`);
      }
    }
    expect(open.sort()).toEqual(PUBLIC);
  });

  it('does not let a request choose its own role', async () => {
    const { body } = await http()
      .post('/auth/sign-up')
      .send({ ...account, role: 'admin' })
      .expect(400);
    expect(body.details).toEqual([
      { field: 'role', message: 'property role should not exist' },
    ]);
  });

  it('follows the role of the account', async () => {
    const { body: passenger } = await http()
      .post('/auth/sign-up')
      .send(account)
      .expect(201);
    expect(passenger.user.role).toBe('passenger');
    const { body } = await get('/sample/admins', passenger.accessToken).expect(
      403,
    );
    expect(body.code).toBe('NOT_ALLOWED');

    const auth = app.get(AuthService);
    expect(await auth.setRole('Roles@example.com', 'admin')).toBe(true);
    // The old session cannot be used to keep the old role.
    await http()
      .post('/auth/refresh')
      .send({ refreshToken: passenger.refreshToken })
      .expect(401);

    const admin = await login();
    await get('/sample/admins', admin.accessToken).expect(200, {
      id: passenger.user.id,
      role: 'admin',
    });
    // A role on one endpoint replaces the role on its controller.
    await get('/sample/checkers', admin.accessToken).expect(403);
  });

  it('does not give a role to an unknown email', async () => {
    expect(
      await app.get(AuthService).setRole('nobody@example.com', 'admin'),
    ).toBe(false);
  });
});
