import {
  type CanActivate,
  createParamDecorator,
  type ExecutionContext,
  Injectable,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { Request } from 'express';
import { AppError } from '../common/app-error.js';
import type { AccessTokenPayload } from './auth.service.js';

export interface SignedInUser {
  id: string;
}

type AuthenticatedRequest = Request & { user?: SignedInUser };

/** Lets a request through only if it has a valid access token. */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(private readonly jwt: JwtService) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const [scheme, token] = request.headers.authorization?.split(' ') ?? [];
    if (scheme?.toLowerCase() !== 'bearer' || !token) throw notSignedIn();
    try {
      const { sub } = this.jwt.verify<AccessTokenPayload>(token);
      request.user = { id: sub };
    } catch {
      throw notSignedIn();
    }
    return true;
  }
}

const notSignedIn = () =>
  new AppError(401, 'NOT_SIGNED_IN', 'Please log in first');

/** The user who sent the request. */
export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext) =>
    context.switchToHttp().getRequest<AuthenticatedRequest>().user,
);
