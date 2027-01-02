import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { AuthService } from '../../src/auth/auth.service.js';
import type { Role } from '../../src/users/user.entity.js';

let count = 0;

/** Creates an account, and returns a function that sends requests as that user. */
export async function signIn(
  app: NestExpressApplication,
  role: Role = 'passenger',
) {
  const auth = app.get(AuthService);
  const account = {
    email: `${role}-${process.hrtime.bigint()}-${++count}@example.com`,
    password: 'correct horse',
  };
  let session = await auth.signUp({
    ...account,
    name: 'Sample User',
    phone: '+8801712345678',
  });
  if (role !== 'passenger') {
    await auth.setRole(account.email, role);
    session = await auth.login(account, `test-${count}`);
  }
  const send = (
    method: 'get' | 'post' | 'put' | 'patch' | 'delete',
    path: string,
    body?: object,
  ) =>
    request(app.getHttpServer())
      [method](path)
      .set('authorization', `Bearer ${session.accessToken}`)
      .send(body);
  return { id: session.user.id, token: session.accessToken, send };
}

export type TestUser = Awaited<ReturnType<typeof signIn>>;
