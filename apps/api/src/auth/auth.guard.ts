import {
  type CanActivate,
  type ExecutionContext,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { AppError } from '../common/app-error.js';
import type { Role } from '../users/user.entity.js';
import {
  type AuthenticatedRequest,
  IS_PUBLIC,
  ROLES,
  type SignedInUser,
} from './access.js';
import type { AccessTokenPayload } from './auth.service.js';

/**
 * Runs before every endpoint. A request needs a valid access token unless the
 * endpoint is marked @Public(), and the right role if it is marked @Roles().
 */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly jwt: JwtService,
    private readonly reflector: Reflector,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    const targets = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, targets)) {
      return true;
    }

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    request.user = this.readUser(request.headers.authorization);

    const roles = this.reflector.getAllAndOverride<Role[]>(ROLES, targets);
    if (roles && !roles.includes(request.user.role)) {
      throw new AppError(403, 'NOT_ALLOWED', 'Your account cannot do this');
    }
    return true;
  }

  private readUser(header: string | undefined): SignedInUser {
    const [scheme, token] = header?.split(' ') ?? [];
    if (scheme?.toLowerCase() === 'bearer' && token) {
      try {
        const { sub, role } = this.jwt.verify<AccessTokenPayload>(token);
        return { id: sub, role };
      } catch {
        // A wrong or expired token is the same as no token.
      }
    }
    throw new AppError(401, 'NOT_SIGNED_IN', 'Please log in first');
  }
}
