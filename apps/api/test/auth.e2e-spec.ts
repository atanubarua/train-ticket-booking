import { JwtService } from '@nestjs/jwt';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { createApp } from './support/create-app.js';

const PASSWORD = 'correct horse';
let count = 0;
const newUser = () => ({
  name: 'Sample User',
  email: `user${++count}@example.com`,
  phone: '01712345678',
  password: PASSWORD,
});

describe('Auth (e2e)', () => {
  let app: NestExpressApplication;
  let db: DataSource;

  beforeAll(async () => {
    app = await createApp();
    db = app.get(DataSource);
  });
  afterAll(() => app.close());

  const post = (path: string, body: object) =>
    request(app.getHttpServer()).post(`/auth/${path}`).send(body);
  const me = (token: string) =>
    request(app.getHttpServer())
      .get('/auth/me')
      .set('authorization', `Bearer ${token}`);
  const signUp = async (user = newUser()) =>
    (await post('sign-up', user).expect(201)).body;
  const refresh = (refreshToken: string) => post('refresh', { refreshToken });

  describe('sign-up', () => {
    it('creates an account and signs in', async () => {
      const user = { ...newUser(), email: ' MixedCase@Example.com ' };
      const body = await signUp(user);
      expect(body.user).toEqual({
        id: expect.any(String),
        name: user.name,
        email: 'mixedcase@example.com',
        phone: '+8801712345678',
        role: 'passenger',
      });
      expect((await me(body.accessToken).expect(200)).body).toEqual(body.user);
    });

    it('stores only hashes', async () => {
      const { user, refreshToken } = await signUp();
      const [saved] = await db.query(
        `SELECT password_hash, token_hash FROM users
         JOIN sessions ON user_id = users.id WHERE users.id = $1`,
        [user.id],
      );
      expect(saved.password_hash).toMatch(/^\$argon2id\$/);
      expect(refreshToken).not.toContain(saved.token_hash);
    });

    it('accepts an email only once, also at the same moment', async () => {
      const user = newUser();
      const results = await Promise.all(
        [1, 2, 3].map(() => post('sign-up', user)),
      );
      expect(results.map(({ status }) => status).sort((a, b) => a - b)).toEqual(
        [201, 409, 409],
      );
    });

    it.each([
      ['email', 'not-an-email'],
      ['phone', '+14155550123'],
      ['phone', '01212345678'],
      ['password', 'short'],
      ['name', '   '],
    ])('rejects a wrong %s: %s', async (field, value) => {
      const { body } = await post('sign-up', {
        ...newUser(),
        [field]: value,
      }).expect(400);
      expect(body.details.map((item: any) => item.field)).toEqual([field]);
    });
  });

  describe('login', () => {
    it('works with the right password, in any letter case for email', async () => {
      const user = newUser();
      await signUp(user);
      const { body } = await post('login', {
        email: user.email.toUpperCase(),
        password: PASSWORD,
      }).expect(200);
      await me(body.accessToken).expect(200);
    });

    it('gives the same error for a wrong password and an unknown email', async () => {
      const user = newUser();
      await signUp(user);
      const wrong = await post('login', {
        email: user.email,
        password: 'wrong',
      }).expect(401);
      const unknown = await post('login', {
        email: 'nobody@example.com',
        password: 'wrong',
      }).expect(401);
      const { requestId: _a, ...first } = wrong.body;
      const { requestId: _b, ...second } = unknown.body;
      expect(first).toEqual(second);
    });

    it('stops repeated attempts on one account', async () => {
      const user = newUser();
      await signUp(user);
      const attempt = (password: string) =>
        post('login', { email: user.email, password });
      for (let i = 0; i < 5; i++) await attempt('wrong').expect(401);
      const { body, headers } = await attempt(PASSWORD).expect(429);
      expect(body.code).toBe('TOO_MANY_REQUESTS');
      expect(Number(headers['retry-after'])).toBeGreaterThan(0);
    });
  });

  describe('access token', () => {
    it.each([
      ['missing', ''],
      ['not valid', 'abc.def.ghi'],
    ])('is refused when it is %s', async (_name, token) => {
      const { body } = await me(token).expect(401);
      expect(body.code).toBe('NOT_SIGNED_IN');
    });

    it('is refused after it expires', async () => {
      const { user } = await signUp();
      const token = app
        .get(JwtService)
        .sign({ sub: user.id }, { expiresIn: -1 });
      await me(token).expect(401);
    });

    it('is refused when it is signed with another key', async () => {
      const { user } = await signUp();
      const token = new JwtService({ secret: 'another' }).sign({
        sub: user.id,
      });
      await me(token).expect(401);
    });
  });

  describe('refresh token', () => {
    it('is replaced each time', async () => {
      const first = await signUp();
      const second = (await refresh(first.refreshToken).expect(200)).body;
      expect(second.refreshToken).not.toBe(first.refreshToken);
      await me(second.accessToken).expect(200);
      await refresh(second.refreshToken).expect(200);
    });

    it('ends the whole session when an old one is used again', async () => {
      const first = await signUp();
      const second = (await refresh(first.refreshToken).expect(200)).body;
      const { body } = await refresh(first.refreshToken).expect(401);
      expect(body.code).toBe('SESSION_ENDED');
      await refresh(second.refreshToken).expect(401);
    });

    it('works once when it is used twice at the same moment', async () => {
      const { refreshToken } = await signUp();
      const results = await Promise.all(
        Array.from({ length: 8 }, () => refresh(refreshToken)),
      );
      const statuses = results.map(({ status }) => status);
      expect(statuses.filter((status) => status === 200)).toHaveLength(1);
      expect(statuses.filter((status) => status === 401)).toHaveLength(7);
    });

    it('is refused after the session expires', async () => {
      const { user, refreshToken } = await signUp();
      await db.query(
        `UPDATE sessions SET expires_at = now() - interval '1 second' WHERE user_id = $1`,
        [user.id],
      );
      await refresh(refreshToken).expect(401);
    });

    it('is refused when it is not a token', async () => {
      await refresh('abc').expect(401);
    });

    it('is cancelled by signing out, and other sessions stay', async () => {
      const user = newUser();
      const phone = await signUp(user);
      const laptop = (
        await post('login', { email: user.email, password: PASSWORD })
      ).body;
      await post('logout', { refreshToken: phone.refreshToken }).expect(204);
      await refresh(phone.refreshToken).expect(401);
      await refresh(laptop.refreshToken).expect(200);
      // Signing out again is safe.
      await post('logout', { refreshToken: phone.refreshToken }).expect(204);
    });
  });
});
