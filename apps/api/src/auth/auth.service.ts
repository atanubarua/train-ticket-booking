import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import { hash, verify } from '@node-rs/argon2';
import { LessThan, MoreThan, type Repository } from 'typeorm';
import { AppError } from '../common/app-error.js';
import { RateLimiter } from '../common/rate-limiter.js';
import { Env } from '../config/env.js';
import { isUniqueViolation } from '../database/errors.js';
import { type Role, User } from '../users/user.entity.js';
import type {
  LoginDto,
  SignedInResponse,
  SignUpDto,
  TokensResponse,
  UserResponse,
} from './auth.dto.js';
import { Session } from './session.entity.js';

const MINUTE = 60;
const DAY_MS = 24 * 60 * 60 * 1000;

/** What an access token says about its user. */
export interface AccessTokenPayload {
  sub: string;
  role: Role;
}

@Injectable()
export class AuthService {
  // Checked when the email is unknown, so both cases take the same time.
  private readonly unknownUserHash = hash(randomUUID());

  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(Session) private readonly sessions: Repository<Session>,
    private readonly jwt: JwtService,
    private readonly rateLimiter: RateLimiter,
    private readonly env: Env,
  ) {}

  async signUp({ password, ...details }: SignUpDto): Promise<SignedInResponse> {
    const user = this.users.create({
      ...details,
      passwordHash: await hash(password),
    });
    try {
      await this.users.insert(user);
    } catch (error) {
      if (isUniqueViolation(error, 'users_email_unique')) {
        throw new AppError(
          409,
          'EMAIL_TAKEN',
          'An account with this email already exists',
        );
      }
      throw error;
    }
    return this.startSession(user);
  }

  async login(
    { email, password }: LoginDto,
    ip: string,
  ): Promise<SignedInResponse> {
    const attempts = `login:${ip}:${email}`;
    await this.rateLimiter.hit(`login:${ip}`, 30, 15 * MINUTE);
    await this.rateLimiter.hit(attempts, 5, 15 * MINUTE);

    const user = await this.users
      .createQueryBuilder('user')
      .addSelect('user.passwordHash')
      .where({ email })
      .getOne();
    const matches = await verify(
      user?.passwordHash ?? (await this.unknownUserHash),
      password,
    );
    if (!user || !matches) {
      throw new AppError(
        401,
        'WRONG_LOGIN',
        'The email or password is not correct',
      );
    }
    await this.rateLimiter.reset(attempts);
    return this.startSession(user);
  }

  /** Swaps a refresh token for a new one. An old token ends the session. */
  async refresh(refreshToken: string): Promise<TokensResponse> {
    const { sessionId, tokenHash } = readRefreshToken(refreshToken);
    const next = createRefreshToken(sessionId);
    // One statement, so the same token cannot be used twice at the same moment.
    const { raw } = await this.sessions
      .createQueryBuilder()
      .update({ tokenHash: next.tokenHash })
      .where({ id: sessionId, tokenHash, expiresAt: MoreThan(new Date()) })
      .returning('user_id')
      .execute();
    const [session] = raw as { user_id: string }[];
    if (!session) {
      await this.sessions.delete({ id: sessionId });
      throw sessionEnded();
    }
    // Reads the role again, because it can change during a session.
    const user = await this.users.findOneByOrFail({ id: session.user_id });
    return this.tokens(user, next.token);
  }

  /** Does nothing if the session has already ended. */
  async logout(refreshToken: string): Promise<void> {
    const { sessionId, tokenHash } = readRefreshToken(refreshToken);
    await this.sessions.delete({ id: sessionId, tokenHash });
  }

  async getUser(id: string): Promise<UserResponse> {
    const user = await this.users.findOneBy({ id });
    if (!user) throw sessionEnded();
    return toResponse(user);
  }

  /** Ends the user's sessions too. Returns false if there is no such user. */
  async setRole(email: string, role: Role): Promise<boolean> {
    const user = await this.users.findOneBy({ email: email.toLowerCase() });
    if (!user) return false;
    await this.users.update(user.id, { role });
    await this.sessions.delete({ userId: user.id });
    return true;
  }

  private async startSession(user: User): Promise<SignedInResponse> {
    await this.sessions.delete({
      userId: user.id,
      expiresAt: LessThan(new Date()),
    });
    const id = randomUUID();
    const { token, tokenHash } = createRefreshToken(id);
    await this.sessions.insert({
      id,
      userId: user.id,
      tokenHash,
      expiresAt: new Date(Date.now() + this.env.SESSION_DAYS * DAY_MS),
    });
    return { ...this.tokens(user, token), user: toResponse(user) };
  }

  private tokens(user: User, refreshToken: string) {
    const payload: AccessTokenPayload = { sub: user.id, role: user.role };
    return {
      accessToken: this.jwt.sign(payload),
      expiresIn: this.env.ACCESS_TOKEN_MINUTES * MINUTE,
      refreshToken,
    };
  }
}

const sessionEnded = () =>
  new AppError(401, 'SESSION_ENDED', 'Please log in again');

const toResponse = (user: User): UserResponse => ({
  id: user.id,
  name: user.name,
  email: user.email,
  phone: user.phone,
  role: user.role,
});

// A refresh token is "<session id>.<secret>". Only a hash of it is stored. The
// secret is random and long, so a fast hash is safe here.
const hashToken = (token: string) =>
  createHash('sha256').update(token).digest('base64url');

function createRefreshToken(sessionId: string) {
  const token = `${sessionId}.${randomBytes(32).toString('base64url')}`;
  return { token, tokenHash: hashToken(token) };
}

function readRefreshToken(token: string) {
  const [sessionId] = token.split('.');
  if (!/^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/.test(sessionId)) {
    throw sessionEnded();
  }
  return { sessionId, tokenHash: hashToken(token) };
}
