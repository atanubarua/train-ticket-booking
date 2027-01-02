import {
  createParamDecorator,
  type ExecutionContext,
  SetMetadata,
} from '@nestjs/common';
import type { Request } from 'express';
import type { Role } from '../users/user.entity.js';

export interface SignedInUser {
  id: string;
  role: Role;
}

export type AuthenticatedRequest = Request & { user?: SignedInUser };

export const IS_PUBLIC = 'isPublic';
export const ROLES = 'roles';

/** Lets people use an endpoint without signing in. */
export const Public = () => SetMetadata(IS_PUBLIC, true);

/** Lets only these roles use an endpoint. */
export const Roles = (...roles: Role[]) => SetMetadata(ROLES, roles);

/** The user who sent the request. */
export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext) =>
    context.switchToHttp().getRequest<AuthenticatedRequest>().user,
);
